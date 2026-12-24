import prisma from '../lib/prisma.js';
import { round2 } from '../lib/pricing.js';
import { computeSummaryInCurrency, projectScopeForUser } from '../lib/financeHelpers.js';

export { createInvoice, deleteInvoice, updateInvoice } from './financeInvoiceController.js';
export {
  createExpense,
  createSubscription,
  deleteExpense,
  deleteSubscription,
  invoiceSubscriptionPeriod,
  updateExpense,
} from './financeExpenseSubController.js';

// ── GET /api/projects/:id/finance ──────────────────────
export async function getProjectFinance(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });

    const [config, project] = await Promise.all([
      prisma.systemConfig.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } }),
      prisma.project.findFirst({
        where: { id: projectId, ...projectScopeForUser(req.user) },
        include: {
          client: { select: { id: true, nombre: true } },
          invoices: {
            where: { deletedAt: null },
            orderBy: [{ issueDate: 'desc' }, { id: 'desc' }],
            include: {
              supplier: { select: { id: true, nombre: true } },
              user: { select: { id: true, nombre: true } },
            },
          },
          expenses: {
            orderBy: [{ date: 'desc' }, { id: 'desc' }],
            include: {
              user: { select: { id: true, nombre: true } },
              supplier: { select: { id: true, nombre: true } },
            },
          },
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            include: {
              periods: {
                orderBy: { periodNumber: 'asc' },
                include: {
                  invoices: {
                    select: {
                      id: true,
                      number: true,
                      status: true,
                      totalAmount: true,
                      currency: true,
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    if (!project || project.deletedAt)
      return res.status(404).json({ error: 'Proyecto no encontrado.' });

    const defaultUsdRate = config.defaultUsdRate || 1200;
    const summaryArs = computeSummaryInCurrency(project, 'ARS', defaultUsdRate);
    const summaryUsd = computeSummaryInCurrency(project, 'USD', defaultUsdRate);

    res.json({
      project: {
        id: project.id,
        code: project.code,
        name: project.name,
        currency: project.currency,
        budgetAmount: project.budgetAmount,
        iibbRatePct: project.iibbRatePct,
        gananciasRatePct: project.gananciasRatePct,
        client: project.client,
      },
      invoices: project.invoices,
      expenses: project.expenses,
      subscriptions: project.subscriptions,
      summaryArs,
      summaryUsd,
      defaultUsdRate,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── GET /api/finance/overview ──────────────────────────
export async function getFinanceOverview(req, res) {
  try {
    const scope = projectScopeForUser(req.user);
    const [config, projects, pendingClientInvoices, pendingSupplierInvoices, duePeriods] =
      await Promise.all([
        prisma.systemConfig.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } }),
        prisma.project.findMany({
          where: scope,
          include: {
            client: { select: { id: true, nombre: true } },
            invoices: { where: { deletedAt: null } },
            expenses: true,
            subscriptions: { include: { periods: true } },
          },
          orderBy: { updatedAt: 'desc' },
        }),
        prisma.projectInvoice.findMany({
          where: {
            deletedAt: null,
            project: scope,
            direction: 'EMITIDA',
            status: { in: ['PENDIENTE', 'PARCIAL', 'VENCIDA'] },
          },
          include: {
            project: {
              select: { id: true, code: true, name: true, client: { select: { nombre: true } } },
            },
          },
          orderBy: { dueDate: 'asc' },
          take: 25,
        }),
        prisma.projectInvoice.findMany({
          where: {
            deletedAt: null,
            project: scope,
            direction: 'RECIBIDA',
            status: { in: ['PENDIENTE', 'PARCIAL', 'VENCIDA'] },
          },
          include: {
            project: { select: { id: true, code: true, name: true } },
            supplier: { select: { id: true, nombre: true } },
          },
          orderBy: { dueDate: 'asc' },
          take: 25,
        }),
        prisma.subscriptionPeriod.findMany({
          where: {
            status: 'PENDIENTE',
            subscription: { project: scope },
            dueDate: {
              lte: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0, 23, 59, 59),
            },
          },
          include: {
            subscription: {
              include: {
                project: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                    client: { select: { nombre: true } },
                  },
                },
              },
            },
          },
          orderBy: { dueDate: 'asc' },
          take: 30,
        }),
      ]);

    const defaultUsdRate = config.defaultUsdRate || 1200;

    const projectRows = projects.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      status: p.status,
      client: p.client,
      summaryArs: computeSummaryInCurrency(p, 'ARS', defaultUsdRate),
      summaryUsd: computeSummaryInCurrency(p, 'USD', defaultUsdRate),
    }));

    const sumSummaries = (key, curr) =>
      projectRows.reduce(
        (acc, r) => ({
          invoicedNet: round2(acc.invoicedNet + r[key].invoicedNet),
          purchasesNet: round2(acc.purchasesNet + r[key].purchasesNet),
          informalExpenses: round2(acc.informalExpenses + r[key].informalExpenses),
          ivaBalance: round2(acc.ivaBalance + r[key].ivaBalance),
          iibbBalance: round2(acc.iibbBalance + r[key].iibbBalance),
          iibbNetPayable: round2(acc.iibbNetPayable + r[key].iibbNetPayable),
          gananciasNetPayable: round2(acc.gananciasNetPayable + r[key].gananciasNetPayable),
          realNetResult: round2(acc.realNetResult + r[key].realNetResult),
          currency: curr,
        }),
        {
          currency: curr,
          invoicedNet: 0,
          purchasesNet: 0,
          informalExpenses: 0,
          ivaBalance: 0,
          iibbBalance: 0,
          iibbNetPayable: 0,
          gananciasNetPayable: 0,
          realNetResult: 0,
        },
      );

    res.json({
      defaultUsdRate,
      totalsArs: sumSummaries('summaryArs', 'ARS'),
      totalsUsd: sumSummaries('summaryUsd', 'USD'),
      projects: projectRows,
      pendingClientInvoices,
      pendingSupplierInvoices,
      dueSubscriptionPeriods: duePeriods,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
