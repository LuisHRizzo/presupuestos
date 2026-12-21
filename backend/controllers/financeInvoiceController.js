import prisma from '../lib/prisma.js';
import { round2 } from '../lib/pricing.js';
import { logAudit } from '../lib/audit.js';
import { assertProjectUnlocked, requireCriticalConfirmation } from '../lib/security.js';
import { createInvoiceSchema, updateInvoiceSchema } from '../lib/financeHelpers.js';
import { pushInvoiceToDolibarr, runAutoSyncToDolibarr } from '../services/dolibarrService.js';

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
        : round2(d.netAmount + ivaAmount + d.percepcionesIva + d.percepcionesIibb);

    const created = await prisma.projectInvoice.create({
      data: {
        projectId,
        direction: d.direction,
        invoiceType: d.invoiceType,
        number: d.number,
        issueDate: d.issueDate ?? new Date(),
        dueDate: d.dueDate ?? null,
        status: d.status,
        paidAt: d.status === 'PAGADA' ? (d.paidAt ?? new Date()) : (d.paidAt ?? null),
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
    runAutoSyncToDolibarr(`invoice:${created.id}`, () => pushInvoiceToDolibarr(created.id));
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
    if (!existing || existing.deletedAt)
      return res.status(404).json({ error: 'Factura no encontrada.' });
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
    if (!existing || existing.deletedAt)
      return res.status(404).json({ error: 'Factura no encontrada.' });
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
