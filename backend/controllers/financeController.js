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
    const projectUsdRate =
      Number(project.exchangeRate) > 1 ? Number(project.exchangeRate) : defaultUsdRate;
    const summaryArs = computeSummaryInCurrency(project, 'ARS', projectUsdRate);
    const summaryUsd = computeSummaryInCurrency(project, 'USD', projectUsdRate);

    res.json({
      project: {
        id: project.id,
        code: project.code,
        name: project.name,
        currency: project.currency,
        exchangeRate: project.exchangeRate ?? null,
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
      defaultUsdRate: projectUsdRate,
      globalUsdRate: defaultUsdRate,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── GET /api/finance/overview ──────────────────────────
export async function getFinanceOverview(req, res) {
  try {
    const scope = projectScopeForUser(req.user);
    const [
      config,
      projects,
      pendingClientInvoices,
      pendingSupplierInvoices,
      duePeriods,
      generalInvoices,
      generalExpenses,
    ] = await Promise.all([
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
          direction: 'RECIBIDA',
          status: { in: ['PENDIENTE', 'PARCIAL', 'VENCIDA'] },
          OR: [{ project: scope }, { projectId: null }],
        },
        include: {
          project: { select: { id: true, code: true, name: true } },
          supplier: { select: { id: true, nombre: true } },
          assignedUser: { select: { id: true, nombre: true } },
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
      prisma.projectInvoice.findMany({
        where: { deletedAt: null, projectId: null },
        include: {
          supplier: { select: { id: true, nombre: true } },
          assignedUser: { select: { id: true, nombre: true } },
          user: { select: { id: true, nombre: true } },
        },
        orderBy: [{ issueDate: 'desc' }, { id: 'desc' }],
      }),
      prisma.projectExpense.findMany({
        where: { projectId: null },
        include: {
          supplier: { select: { id: true, nombre: true } },
          assignedUser: { select: { id: true, nombre: true } },
          user: { select: { id: true, nombre: true } },
        },
        orderBy: [{ date: 'desc' }, { id: 'desc' }],
      }),
    ]);

    const defaultUsdRate = config.defaultUsdRate || 1200;

    const projectRows = projects.map((p) => {
      const projectUsdRate = Number(p.exchangeRate) > 1 ? Number(p.exchangeRate) : defaultUsdRate;
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        status: p.status,
        client: p.client,
        exchangeRate: p.exchangeRate ?? null,
        summaryArs: computeSummaryInCurrency(p, 'ARS', projectUsdRate),
        summaryUsd: computeSummaryInCurrency(p, 'USD', projectUsdRate),
      };
    });

    const generalPseudoProject = {
      invoices: generalInvoices,
      expenses: generalExpenses,
      iibbRatePct: 0,
      gananciasRatePct: 0,
    };
    const generalSummaryArs = computeSummaryInCurrency(generalPseudoProject, 'ARS', defaultUsdRate);
    const generalSummaryUsd = computeSummaryInCurrency(generalPseudoProject, 'USD', defaultUsdRate);

    const sumSummaries = (key, curr, extraSummary) => {
      const base = projectRows.reduce(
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
      return {
        ...base,
        purchasesNet: round2(base.purchasesNet + extraSummary.purchasesNet),
        informalExpenses: round2(base.informalExpenses + extraSummary.informalExpenses),
        ivaBalance: round2(base.ivaBalance + extraSummary.ivaBalance),
        iibbBalance: round2(base.iibbBalance + extraSummary.iibbBalance),
        realNetResult: round2(base.realNetResult + extraSummary.realNetResult),
      };
    };

    res.json({
      defaultUsdRate,
      totalsArs: sumSummaries('summaryArs', 'ARS', generalSummaryArs),
      totalsUsd: sumSummaries('summaryUsd', 'USD', generalSummaryUsd),
      projects: projectRows,
      pendingClientInvoices,
      pendingSupplierInvoices,
      dueSubscriptionPeriods: duePeriods,
      generalInvoices,
      generalExpenses,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
