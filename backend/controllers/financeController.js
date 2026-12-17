import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { round2 } from '../lib/pricing.js';
import { logAudit } from '../lib/audit.js';
import { assertProjectUnlocked, requireCriticalConfirmation } from '../lib/security.js';

const INVOICE_DIRECTIONS = ['EMITIDA', 'RECIBIDA'];
const INVOICE_TYPES = ['FACTURA_A', 'FACTURA_B', 'FACTURA_C', 'NOTA_CREDITO', 'NOTA_DEBITO'];
const INVOICE_STATUSES = ['PENDIENTE', 'PARCIAL', 'PAGADA', 'VENCIDA', 'ANULADA'];
const EXPENSE_CATEGORIES = [
  'VIATICOS',
  'FLETE',
  'MANO_OBRA',
  'MATERIALES_MENORES',
  'PEAJES',
  'OTRO',
];
const SUB_FREQUENCIES = ['MENSUAL', 'TRIMESTRAL', 'SEMESTRAL', 'ANUAL'];
const SUB_ADJUSTMENTS = ['NONE', 'USD_TC', 'IPC_PCT'];
const CURRENCIES = ['USD', 'ARS'];

const FREQUENCY_MONTHS = {
  MENSUAL: 1,
  TRIMESTRAL: 3,
  SEMESTRAL: 6,
  ANUAL: 12,
};

const optionalDateSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val.trim() === '') return null;
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return 'INVALID_DATE';
    return d;
  })
  .refine((val) => val !== 'INVALID_DATE', { message: 'Formato de fecha inválido.' });

const createInvoiceSchema = z.object({
  direction: z.enum(INVOICE_DIRECTIONS),
  invoiceType: z.enum(INVOICE_TYPES).default('FACTURA_A'),
  number: z.string().trim().min(2, 'El número de comprobante es requerido'),
  issueDate: optionalDateSchema,
  dueDate: optionalDateSchema,
  status: z.enum(INVOICE_STATUSES).default('PENDIENTE'),
  paidAt: optionalDateSchema,
  paymentNotes: z.string().trim().max(300).nullable().optional(),
  supplierId: z.coerce.number().int().positive().nullable().optional(),
  counterpartyName: z.string().trim().max(150).nullable().optional(),
  currency: z.enum(CURRENCIES).default('ARS'),
  exchangeRate: z.coerce.number().positive().default(1200),
  netAmount: z.coerce.number().min(0),
  ivaRatePct: z.coerce.number().min(0).max(50).default(21),
  ivaAmount: z.coerce.number().min(0).optional(),
  retencionesIva: z.coerce.number().min(0).default(0),
  percepcionesIva: z.coerce.number().min(0).default(0),
  retencionesIibb: z.coerce.number().min(0).default(0),
  percepcionesIibb: z.coerce.number().min(0).default(0),
  retencionesGanancias: z.coerce.number().min(0).default(0),
  totalAmount: z.coerce.number().min(0).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const updateInvoiceSchema = createInvoiceSchema.partial();

const createExpenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES).default('OTRO'),
  description: z.string().trim().min(2, 'La descripción del gasto es requerida'),
  date: optionalDateSchema,
  currency: z.enum(CURRENCIES).default('ARS'),
  exchangeRate: z.coerce.number().positive().default(1200),
  amount: z.coerce.number().positive('El monto debe ser mayor a 0'),
  notes: z.string().trim().max(500).nullable().optional(),
});

const updateExpenseSchema = createExpenseSchema.partial();

const createSubscriptionSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del abono es requerido'),
  frequency: z.enum(SUB_FREQUENCIES).default('MENSUAL'),
  currency: z.enum(CURRENCIES).default('USD'),
  baseAmount: z.coerce.number().positive('El monto base debe ser mayor a 0'),
  ivaRatePct: z.coerce.number().min(0).max(50).default(21),
  adjustmentType: z.enum(SUB_ADJUSTMENTS).default('USD_TC'),
  startDate: optionalDateSchema,
  totalPeriods: z.coerce.number().int().min(1).max(60).default(12),
  notes: z.string().trim().max(500).nullable().optional(),
});

const invoicePeriodSchema = z.object({
  invoiceNumber: z.string().trim().min(2, 'El número de factura es requerido'),
  invoiceType: z.enum(INVOICE_TYPES).default('FACTURA_A'),
  issueDate: optionalDateSchema,
  dueDate: optionalDateSchema,
  exchangeRate: z.coerce.number().positive().default(1200),
  adjustmentPct: z.coerce.number().min(-50).max(500).default(0),
  billInArs: z.boolean().default(true),
  ivaRatePct: z.coerce.number().min(0).max(50).optional(),
});

function toArs(amount, currency, rate, fallbackRate) {
  const val = Number(amount || 0);
  if (currency === 'ARS') return val;
  const effectiveRate = Number(rate) > 1 ? Number(rate) : fallbackRate;
  return val * effectiveRate;
}

function toUsd(amount, currency, rate, fallbackRate) {
  const val = Number(amount || 0);
  if (currency === 'USD') return val;
  const effectiveRate = Number(rate) > 1 ? Number(rate) : fallbackRate;
  return effectiveRate > 0 ? val / effectiveRate : 0;
}

function formatPeriodLabel(date) {
  return date.toLocaleDateString('es-AR', { month: 'short', year: 'numeric' });
}

function computeSummaryInCurrency(project, targetCurrency, fallbackUsdRate) {
  const conv = (amount, curr, rate) =>
    targetCurrency === 'ARS'
      ? toArs(amount, curr, rate, fallbackUsdRate)
      : toUsd(amount, curr, rate, fallbackUsdRate);

  let invoicedNet = 0;
  let invoicedTotal = 0;
  let collectedTotal = 0;
  let purchasesNet = 0;
  let purchasesTotal = 0;
  let paidToSuppliersTotal = 0;
  let ivaDebito = 0;
  let ivaCredito = 0;
  let ivaRetPer = 0;
  let iibbRetPer = 0;
  let gananciasRet = 0;

  for (const inv of project.invoices || []) {
    if (inv.status === 'ANULADA') continue;
    const sign = inv.invoiceType === 'NOTA_CREDITO' ? -1 : 1;
    const rate = inv.exchangeRate || fallbackUsdRate;

    const net = conv(inv.netAmount, inv.currency, rate) * sign;
    const iva = conv(inv.ivaAmount, inv.currency, rate) * sign;
    const total = conv(inv.totalAmount, inv.currency, rate) * sign;
    const retIva = conv(inv.retencionesIva, inv.currency, rate) * sign;
    const perIva = conv(inv.percepcionesIva, inv.currency, rate) * sign;
    const retIibb = conv(inv.retencionesIibb, inv.currency, rate) * sign;
    const perIibb = conv(inv.percepcionesIibb, inv.currency, rate) * sign;
    const retGan = conv(inv.retencionesGanancias, inv.currency, rate) * sign;

    if (inv.direction === 'EMITIDA') {
      invoicedNet += net;
      invoicedTotal += total;
      ivaDebito += iva;
      ivaRetPer += retIva;
      iibbRetPer += retIibb;
      gananciasRet += retGan;
      if (inv.status === 'PAGADA') collectedTotal += total;
    } else {
      purchasesNet += net;
      purchasesTotal += total;
      ivaCredito += iva;
      ivaRetPer += perIva;
      iibbRetPer += perIibb;
      if (inv.status === 'PAGADA') paidToSuppliersTotal += total;
    }
  }

  let informalExpenses = 0;
  for (const exp of project.expenses || []) {
    informalExpenses += conv(exp.amount, exp.currency, exp.exchangeRate || fallbackUsdRate);
  }

  // Abonos devengados hasta fin del mes actual (prorrateo)
  const now = new Date();
  const endOfCurrentMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
  let accruedSubscriptionsNet = 0;
  for (const sub of project.subscriptions || []) {
    if (!sub.active) continue;
    for (const p of sub.periods || []) {
      if (new Date(p.dueDate) <= endOfCurrentMonth) {
        accruedSubscriptionsNet += conv(p.netAmount, sub.currency, fallbackUsdRate);
      }
    }
  }

  const iibbRate = Number(project.iibbRatePct ?? 3.5);
  const gananciasRate = Number(project.gananciasRatePct ?? 30);

  const ivaBalance = ivaDebito - ivaCredito - ivaRetPer;
  const iibbEstimated = Math.max(0, invoicedNet) * (iibbRate / 100);
  const iibbNetPayable = Math.max(0, iibbEstimated - iibbRetPer);

  const fiscalProfit = invoicedNet - purchasesNet - iibbNetPayable;
  const gananciasEstimated = Math.max(0, fiscalProfit) * (gananciasRate / 100);
  const gananciasNetPayable = Math.max(0, gananciasEstimated - gananciasRet);

  const fiscalNetResult = fiscalProfit - gananciasNetPayable;
  const realNetResult =
    invoicedNet - purchasesNet - informalExpenses - iibbNetPayable - gananciasNetPayable;
  const realMarginPct = invoicedNet > 0 ? round2((realNetResult / invoicedNet) * 100) : 0;

  const budgetAmount = conv(project.budgetAmount || 0, project.currency || 'USD', fallbackUsdRate);

  return {
    currency: targetCurrency,
    budgetAmount: round2(budgetAmount),
    invoicedNet: round2(invoicedNet),
    invoicedTotal: round2(invoicedTotal),
    collectedTotal: round2(collectedTotal),
    accruedSubscriptionsNet: round2(accruedSubscriptionsNet),
    purchasesNet: round2(purchasesNet),
    purchasesTotal: round2(purchasesTotal),
    paidToSuppliersTotal: round2(paidToSuppliersTotal),
    informalExpenses: round2(informalExpenses),
    ivaDebito: round2(ivaDebito),
    ivaCredito: round2(ivaCredito),
    ivaRetPer: round2(ivaRetPer),
    ivaBalance: round2(ivaBalance),
    iibbRatePct: iibbRate,
    iibbEstimated: round2(iibbEstimated),
    iibbRetPer: round2(iibbRetPer),
    iibbNetPayable: round2(iibbNetPayable),
    gananciasRatePct: gananciasRate,
    fiscalProfit: round2(fiscalProfit),
    gananciasEstimated: round2(gananciasEstimated),
    gananciasRet: round2(gananciasRet),
    gananciasNetPayable: round2(gananciasNetPayable),
    fiscalNetResult: round2(fiscalNetResult),
    realNetResult: round2(realNetResult),
    realMarginPct,
  };
}

// ── GET /api/projects/:id/finance ──────────────────────
export async function getProjectFinance(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });

    const [config, project] = await Promise.all([
      prisma.systemConfig.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } }),
      prisma.project.findUnique({
        where: { id: projectId },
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
            include: { user: { select: { id: true, nombre: true } } },
          },
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            include: {
              periods: {
                orderBy: { periodNumber: 'asc' },
                include: {
                  invoices: {
                    select: { id: true, number: true, status: true, totalAmount: true, currency: true },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    if (!project || project.deletedAt) return res.status(404).json({ error: 'Proyecto no encontrado.' });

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
    const [config, projects, pendingClientInvoices, pendingSupplierInvoices, duePeriods] =
      await Promise.all([
        prisma.systemConfig.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } }),
        prisma.project.findMany({
          where: { deletedAt: null },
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
            project: { deletedAt: null },
            direction: 'EMITIDA',
            status: { in: ['PENDIENTE', 'PARCIAL', 'VENCIDA'] },
          },
          include: { project: { select: { id: true, code: true, name: true, client: { select: { nombre: true } } } } },
          orderBy: { dueDate: 'asc' },
          take: 25,
        }),
        prisma.projectInvoice.findMany({
          where: {
            deletedAt: null,
            project: { deletedAt: null },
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
            subscription: { project: { deletedAt: null } },
            dueDate: {
              lte: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0, 23, 59, 59),
            },
          },
          include: {
            subscription: {
              include: {
                project: {
                  select: { id: true, code: true, name: true, client: { select: { nombre: true } } },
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
      projectRows.reduce((acc, r) => ({
        invoicedNet: round2(acc.invoicedNet + r[key].invoicedNet),
        purchasesNet: round2(acc.purchasesNet + r[key].purchasesNet),
        informalExpenses: round2(acc.informalExpenses + r[key].informalExpenses),
        ivaBalance: round2(acc.ivaBalance + r[key].ivaBalance),
        iibbNetPayable: round2(acc.iibbNetPayable + r[key].iibbNetPayable),
        gananciasNetPayable: round2(acc.gananciasNetPayable + r[key].gananciasNetPayable),
        realNetResult: round2(acc.realNetResult + r[key].realNetResult),
        currency: curr,
      }), {
        currency: curr,
        invoicedNet: 0,
        purchasesNet: 0,
        informalExpenses: 0,
        ivaBalance: 0,
        iibbNetPayable: 0,
        gananciasNetPayable: 0,
        realNetResult: 0,
      });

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

// ── FACTURAS ───────────────────────────────────────────
export async function createInvoice(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });
    if (!(await assertProjectUnlocked(projectId, res))) return;

    const parsed = createInvoiceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const ivaAmount =
      d.ivaAmount !== undefined ? round2(d.ivaAmount) : round2(d.netAmount * (d.ivaRatePct / 100));
    const totalAmount =
      d.totalAmount !== undefined
        ? round2(d.totalAmount)
        : round2(
            d.netAmount +
              ivaAmount +
              d.percepcionesIva +
              d.percepcionesIibb,
          );

    const created = await prisma.projectInvoice.create({
      data: {
        projectId,
        direction: d.direction,
        invoiceType: d.invoiceType,
        number: d.number,
        issueDate: d.issueDate ?? new Date(),
        dueDate: d.dueDate ?? null,
        status: d.status,
        paidAt: d.status === 'PAGADA' ? d.paidAt ?? new Date() : d.paidAt ?? null,
        paymentNotes: d.paymentNotes || null,
        supplierId: d.supplierId ?? null,
        counterpartyName: d.counterpartyName || null,
        currency: d.currency,
        exchangeRate: d.exchangeRate,
        netAmount: round2(d.netAmount),
        ivaRatePct: round2(d.ivaRatePct),
        ivaAmount,
        retencionesIva: round2(d.retencionesIva),
        percepcionesIva: round2(d.percepcionesIva),
        retencionesIibb: round2(d.retencionesIibb),
        percepcionesIibb: round2(d.percepcionesIibb),
        retencionesGanancias: round2(d.retencionesGanancias),
        totalAmount,
        notes: d.notes || null,
        userId: req.user.id,
      },
      include: {
        supplier: { select: { id: true, nombre: true } },
        user: { select: { id: true, nombre: true } },
      },
    });

    res.status(201).json(created);
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'INVOICE',
      entityId: created.id,
      entityLabel: created.number,
      projectId,
      summary: `${req.user.nombre} registró factura ${created.direction} ${created.number} (${created.currency} ${created.totalAmount})`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function updateInvoice(req, res) {
  try {
    const invoiceId = parseInt(req.params.invoiceId, 10);
    if (Number.isNaN(invoiceId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.projectInvoice.findUnique({ where: { id: invoiceId } });
    if (!existing || existing.deletedAt) return res.status(404).json({ error: 'Factura no encontrada.' });
    if (!(await assertProjectUnlocked(existing.projectId, res))) return;

    const parsed = updateInvoiceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const updated = await prisma.$transaction(async (tx) => {
      const inv = await tx.projectInvoice.update({
        where: { id: invoiceId },
        data: {
          ...(d.status !== undefined ? { status: d.status } : {}),
          ...(d.paidAt !== undefined ? { paidAt: d.paidAt } : {}),
          ...(d.status === 'PAGADA' && !existing.paidAt && d.paidAt === undefined
            ? { paidAt: new Date() }
            : {}),
          ...(d.paymentNotes !== undefined ? { paymentNotes: d.paymentNotes || null } : {}),
          ...(d.number !== undefined ? { number: d.number } : {}),
          ...(d.issueDate !== undefined ? { issueDate: d.issueDate } : {}),
          ...(d.dueDate !== undefined ? { dueDate: d.dueDate } : {}),
          ...(d.notes !== undefined ? { notes: d.notes || null } : {}),
        },
        include: {
          supplier: { select: { id: true, nombre: true } },
          user: { select: { id: true, nombre: true } },
        },
      });

      if (existing.subscriptionPeriodId && d.status === 'PAGADA') {
        await tx.subscriptionPeriod.update({
          where: { id: existing.subscriptionPeriodId },
          data: { status: 'COBRADO' },
        });
      }

      return inv;
    });

    res.json(updated);
    await logAudit(req, {
      action: d.status === 'PAGADA' ? 'PAYMENT' : 'UPDATE',
      entityType: 'INVOICE',
      entityId: updated.id,
      entityLabel: updated.number,
      projectId: updated.projectId,
      summary: `${req.user.nombre} ${d.status === 'PAGADA' ? 'registró cobro/pago de' : 'actualizó'} la factura ${updated.number}`,
      changes:
        d.status && d.status !== existing.status
          ? { status: { before: existing.status, after: d.status } }
          : null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function deleteInvoice(req, res) {
  try {
    const invoiceId = parseInt(req.params.invoiceId, 10);
    if (Number.isNaN(invoiceId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.projectInvoice.findUnique({ where: { id: invoiceId } });
    if (!existing || existing.deletedAt) return res.status(404).json({ error: 'Factura no encontrada.' });
    if (!(await assertProjectUnlocked(existing.projectId, res))) return;

    const conf = await requireCriticalConfirmation(req, res);
    if (!conf) return;

    await prisma.$transaction(async (tx) => {
      await tx.projectInvoice.update({
        where: { id: invoiceId },
        data: {
          deletedAt: new Date(),
          deletedById: req.user.id,
          deletionReason: conf.justification,
        },
      });
      if (existing.subscriptionPeriodId) {
        await tx.subscriptionPeriod.update({
          where: { id: existing.subscriptionPeriodId },
          data: { status: 'PENDIENTE' },
        });
      }
    });

    await logAudit(req, {
      action: 'DELETE',
      entityType: 'INVOICE',
      entityId: invoiceId,
      entityLabel: existing.number,
      projectId: existing.projectId,
      summary: `${req.user.nombre} envió a papelera la factura ${existing.number} (${conf.justification})`,
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── GASTOS SIN FACTURA ─────────────────────────────────
export async function createExpense(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });
    if (!(await assertProjectUnlocked(projectId, res))) return;

    const parsed = createExpenseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const created = await prisma.projectExpense.create({
      data: {
        projectId,
        category: d.category,
        description: d.description,
        date: d.date ?? new Date(),
        currency: d.currency,
        exchangeRate: d.exchangeRate,
        amount: round2(d.amount),
        notes: d.notes || null,
        userId: req.user.id,
      },
      include: { user: { select: { id: true, nombre: true } } },
    });

    res.status(201).json(created);
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'EXPENSE',
      entityId: created.id,
      entityLabel: created.description,
      projectId,
      summary: `${req.user.nombre} registró gasto sin factura "${created.description}" (${created.currency} ${created.amount})`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function updateExpense(req, res) {
  try {
    const expenseId = parseInt(req.params.expenseId, 10);
    if (Number.isNaN(expenseId)) return res.status(400).json({ error: 'ID inválido.' });

    const parsed = updateExpenseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const updated = await prisma.projectExpense.update({
      where: { id: expenseId },
      data: {
        ...(d.category !== undefined ? { category: d.category } : {}),
        ...(d.description !== undefined ? { description: d.description } : {}),
        ...(d.date !== undefined ? { date: d.date } : {}),
        ...(d.currency !== undefined ? { currency: d.currency } : {}),
        ...(d.exchangeRate !== undefined ? { exchangeRate: d.exchangeRate } : {}),
        ...(d.amount !== undefined ? { amount: round2(d.amount) } : {}),
        ...(d.notes !== undefined ? { notes: d.notes || null } : {}),
      },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function deleteExpense(req, res) {
  try {
    const expenseId = parseInt(req.params.expenseId, 10);
    if (Number.isNaN(expenseId)) return res.status(400).json({ error: 'ID inválido.' });
    const existing = await prisma.projectExpense.findUnique({ where: { id: expenseId } });
    await prisma.projectExpense.delete({ where: { id: expenseId } });
    if (existing) {
      await logAudit(req, {
        action: 'DELETE',
        entityType: 'EXPENSE',
        entityId: expenseId,
        entityLabel: existing.description,
        projectId: existing.projectId,
        summary: `${req.user.nombre} eliminó el gasto "${existing.description}"`,
      });
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── ABONOS Y PRORRATEO ─────────────────────────────────
export async function createSubscription(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });
    if (!(await assertProjectUnlocked(projectId, res))) return;

    const parsed = createSubscriptionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const start = d.startDate ?? new Date();
    const stepMonths = FREQUENCY_MONTHS[d.frequency] || 1;

    const periodsData = [];
    for (let i = 0; i < d.totalPeriods; i += 1) {
      const dueDate = new Date(start.getFullYear(), start.getMonth() + i * stepMonths, start.getDate());
      periodsData.push({
        periodNumber: i + 1,
        periodLabel: formatPeriodLabel(dueDate),
        dueDate,
        netAmount: round2(d.baseAmount),
        adjustmentPct: 0,
        status: 'PENDIENTE',
      });
    }

    const created = await prisma.projectSubscription.create({
      data: {
        projectId,
        name: d.name,
        frequency: d.frequency,
        currency: d.currency,
        baseAmount: round2(d.baseAmount),
        ivaRatePct: round2(d.ivaRatePct),
        adjustmentType: d.adjustmentType,
        startDate: start,
        totalPeriods: d.totalPeriods,
        notes: d.notes || null,
        periods: { create: periodsData },
      },
      include: {
        periods: { orderBy: { periodNumber: 'asc' } },
      },
    });

    res.status(201).json(created);
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'SUBSCRIPTION',
      entityId: created.id,
      entityLabel: created.name,
      projectId,
      summary: `${req.user.nombre} creó el abono "${created.name}" (${created.totalPeriods} períodos)`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function deleteSubscription(req, res) {
  try {
    const subscriptionId = parseInt(req.params.subscriptionId, 10);
    if (Number.isNaN(subscriptionId)) return res.status(400).json({ error: 'ID inválido.' });
    const existing = await prisma.projectSubscription.findUnique({ where: { id: subscriptionId } });
    if (existing && !(await assertProjectUnlocked(existing.projectId, res))) return;
    await prisma.projectSubscription.delete({ where: { id: subscriptionId } });
    if (existing) {
      await logAudit(req, {
        action: 'DELETE',
        entityType: 'SUBSCRIPTION',
        entityId: subscriptionId,
        entityLabel: existing.name,
        projectId: existing.projectId,
        summary: `${req.user.nombre} eliminó el abono "${existing.name}"`,
      });
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function invoiceSubscriptionPeriod(req, res) {
  try {
    const periodId = parseInt(req.params.periodId, 10);
    if (Number.isNaN(periodId)) return res.status(400).json({ error: 'ID inválido.' });

    const period = await prisma.subscriptionPeriod.findUnique({
      where: { id: periodId },
      include: { subscription: true },
    });
    if (!period) return res.status(404).json({ error: 'Período no encontrado.' });
    if (period.status !== 'PENDIENTE') {
      return res.status(400).json({ error: 'Este período ya fue facturado.' });
    }

    const parsed = invoicePeriodSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const sub = period.subscription;
    const adjustedBaseNet = round2(period.netAmount * (1 + d.adjustmentPct / 100));

    let invoiceCurrency = sub.currency;
    let invoiceNet = adjustedBaseNet;

    if (sub.currency === 'USD' && d.billInArs) {
      invoiceCurrency = 'ARS';
      invoiceNet = round2(adjustedBaseNet * d.exchangeRate);
    }

    const ivaRate = d.ivaRatePct ?? sub.ivaRatePct ?? 21;
    const ivaAmount = round2(invoiceNet * (ivaRate / 100));
    const totalAmount = round2(invoiceNet + ivaAmount);

    const result = await prisma.$transaction(async (tx) => {
      await tx.subscriptionPeriod.update({
        where: { id: periodId },
        data: {
          netAmount: adjustedBaseNet,
          adjustmentPct: round2(d.adjustmentPct),
          status: 'FACTURADO',
        },
      });

      const invoice = await tx.projectInvoice.create({
        data: {
          projectId: sub.projectId,
          direction: 'EMITIDA',
          invoiceType: d.invoiceType,
          number: d.invoiceNumber,
          issueDate: d.issueDate ?? new Date(),
          dueDate: d.dueDate ?? period.dueDate,
          status: 'PENDIENTE',
          currency: invoiceCurrency,
          exchangeRate: d.exchangeRate,
          netAmount: invoiceNet,
          ivaRatePct: ivaRate,
          ivaAmount,
          totalAmount,
          notes: `Abono: ${sub.name} (${period.periodLabel})`,
          subscriptionPeriodId: periodId,
          userId: req.user.id,
        },
      });

      return invoice;
    });

    res.status(201).json(result);
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'INVOICE',
      entityId: result.id,
      entityLabel: result.number,
      projectId: sub.projectId,
      summary: `${req.user.nombre} facturó el período ${period.periodLabel} del abono "${sub.name}" (${result.number})`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
