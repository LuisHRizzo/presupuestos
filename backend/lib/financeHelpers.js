import { z } from 'zod';
import { round2 } from './pricing.js';

export const INVOICE_DIRECTIONS = ['EMITIDA', 'RECIBIDA'];
export const INVOICE_TYPES = ['FACTURA_A', 'FACTURA_B', 'FACTURA_C', 'NOTA_CREDITO', 'NOTA_DEBITO'];
export const INVOICE_STATUSES = ['PENDIENTE', 'PARCIAL', 'PAGADA', 'VENCIDA', 'ANULADA'];
export const EXPENSE_CATEGORIES = [
  'VIATICOS',
  'FLETE',
  'MANO_OBRA',
  'MATERIALES_MENORES',
  'PEAJES',
  'PROVEEDOR',
  'COMISIONES',
  'OTRO',
];
export const SUB_FREQUENCIES = ['MENSUAL', 'TRIMESTRAL', 'SEMESTRAL', 'ANUAL'];
export const SUB_ADJUSTMENTS = ['NONE', 'USD_TC', 'IPC_PCT'];
export const CURRENCIES = ['USD', 'ARS'];

export const FREQUENCY_MONTHS = {
  MENSUAL: 1,
  TRIMESTRAL: 3,
  SEMESTRAL: 6,
  ANUAL: 12,
};

export const optionalDateSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val.trim() === '') return null;
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return 'INVALID_DATE';
    return d;
  })
  .refine((val) => val !== 'INVALID_DATE', { message: 'Formato de fecha inválido.' });

export const ivaBreakdownItemSchema = z.object({
  ratePct: z.coerce.number().min(0).max(50),
  netAmount: z.coerce.number().min(0),
});

export const createInvoiceSchema = z.object({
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
  ivaBreakdown: z.array(ivaBreakdownItemSchema).optional().nullable(),
  retencionesIva: z.coerce.number().min(0).default(0),
  percepcionesIva: z.coerce.number().min(0).default(0),
  retencionesIibb: z.coerce.number().min(0).default(0),
  percepcionesIibb: z.coerce.number().min(0).default(0),
  retencionesGanancias: z.coerce.number().min(0).default(0),
  totalAmount: z.coerce.number().min(0).optional(),
  assignedUserId: z.coerce.number().int().positive().nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const updateInvoiceSchema = createInvoiceSchema.partial();

export const createExpenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES).default('OTRO'),
  description: z.string().trim().min(2, 'La descripción del gasto es requerida'),
  date: optionalDateSchema,
  currency: z.enum(CURRENCIES).default('ARS'),
  exchangeRate: z.coerce.number().positive().default(1200),
  amount: z.coerce.number().positive('El monto debe ser mayor a 0'),
  supplierId: z.coerce.number().int().positive().nullable().optional(),
  assignedUserId: z.coerce.number().int().positive().nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const updateExpenseSchema = createExpenseSchema.partial();

export const createSubscriptionSchema = z.object({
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

export const invoicePeriodSchema = z.object({
  invoiceNumber: z.string().trim().min(2, 'El número de factura es requerido'),
  invoiceType: z.enum(INVOICE_TYPES).default('FACTURA_A'),
  issueDate: optionalDateSchema,
  dueDate: optionalDateSchema,
  exchangeRate: z.coerce.number().positive().default(1200),
  adjustmentPct: z.coerce.number().min(-50).max(500).default(0),
  billInArs: z.boolean().default(true),
  ivaRatePct: z.coerce.number().min(0).max(50).optional(),
});

export function toArs(amount, currency, rate, fallbackRate) {
  const val = Number(amount || 0);
  if (currency === 'ARS') return val;
  const effectiveRate = Number(rate) > 1 ? Number(rate) : fallbackRate;
  return val * effectiveRate;
}

export function toUsd(amount, currency, rate, fallbackRate) {
  const val = Number(amount || 0);
  if (currency === 'USD') return val;
  const effectiveRate = Number(rate) > 1 ? Number(rate) : fallbackRate;
  return effectiveRate > 0 ? val / effectiveRate : 0;
}

export function formatPeriodLabel(date) {
  return date.toLocaleDateString('es-AR', { month: 'short', year: 'numeric' });
}

export function computeSummaryInCurrency(project, targetCurrency, fallbackUsdRate) {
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
  const iibbBalance = iibbEstimated - iibbRetPer;
  const iibbNetPayable = Math.max(0, iibbBalance);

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
    iibbBalance: round2(iibbBalance),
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

export function projectScopeForUser(user) {
  if (user.role === 'ADMIN') return { deletedAt: null };
  return {
    deletedAt: null,
    OR: [
      { pmId: user.id },
      { tasks: { some: { assigneeId: user.id } } },
      { commissions: { some: { userId: user.id } } },
    ],
  };
}
