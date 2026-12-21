import prisma from '../lib/prisma.js';
import { round2 } from '../lib/pricing.js';
import { logAudit } from '../lib/audit.js';
import { assertProjectUnlocked } from '../lib/security.js';
import {
  FREQUENCY_MONTHS,
  createExpenseSchema,
  createSubscriptionSchema,
  formatPeriodLabel,
  invoicePeriodSchema,
  updateExpenseSchema,
} from '../lib/financeHelpers.js';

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
        supplierId: d.supplierId ?? null,
        notes: d.notes || null,
        userId: req.user.id,
      },
      include: {
        user: { select: { id: true, nombre: true } },
        supplier: { select: { id: true, nombre: true } },
      },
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
        ...(d.supplierId !== undefined ? { supplierId: d.supplierId } : {}),
        ...(d.notes !== undefined ? { notes: d.notes || null } : {}),
      },
      include: {
        user: { select: { id: true, nombre: true } },
        supplier: { select: { id: true, nombre: true } },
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
      const dueDate = new Date(
        start.getFullYear(),
        start.getMonth() + i * stepMonths,
        start.getDate(),
      );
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
