import prisma from '../lib/prisma.js';
import { round2 } from '../lib/pricing.js';
import { logAudit } from '../lib/audit.js';
import { createExpenseSchema, createInvoiceSchema } from '../lib/financeHelpers.js';
import { computeInvoiceFinancials } from './financeInvoiceController.js';
import { pushInvoiceToDolibarr, runAutoSyncToDolibarr } from '../services/dolibarrService.js';

export function createGeneralFinanceHandlers({
  prismaClient = prisma,
  auditLogger = logAudit,
  autoSyncFn = runAutoSyncToDolibarr,
  pushInvoiceFn = pushInvoiceToDolibarr,
} = {}) {
  async function validateAssignedUser(userId) {
    if (!userId) return { ok: false, error: 'Seleccioná un usuario asignado al gasto general.' };
    const user = await prismaClient.user.findUnique({
      where: { id: userId },
      select: { id: true, nombre: true, activo: true },
    });
    if (!user || !user.activo) {
      return { ok: false, error: 'El usuario asignado no existe o está inactivo.' };
    }
    return { ok: true, user };
  }

  async function createGeneralInvoice(req, res) {
    try {
      const parsed = createInvoiceSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
      }

      const d = parsed.data;
      const userCheck = await validateAssignedUser(d.assignedUserId);
      if (!userCheck.ok) {
        return res.status(400).json({ error: userCheck.error });
      }

      const fin = computeInvoiceFinancials(d);
      const breakdownNote =
        fin.normalizedBreakdown.length > 1
          ? `IVA mixto: ${fin.normalizedBreakdown
              .map((r) => `${r.ratePct}% s/${r.netAmount} = ${r.ivaAmount}`)
              .join(' | ')}`
          : '';
      const mergedNotes = [d.notes || '', breakdownNote].filter(Boolean).join(' · ') || null;

      const created = await prismaClient.projectInvoice.create({
        data: {
          projectId: null,
          assignedUserId: userCheck.user.id,
          direction: 'RECIBIDA',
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
          netAmount: fin.netAmount,
          ivaRatePct: fin.ivaRatePct,
          ivaAmount: fin.ivaAmount,
          ivaBreakdown: fin.normalizedBreakdown.length > 0 ? fin.normalizedBreakdown : null,
          retencionesIva: fin.retencionesIva,
          percepcionesIva: fin.percepcionesIva,
          retencionesIibb: fin.retencionesIibb,
          percepcionesIibb: fin.percepcionesIibb,
          retencionesGanancias: fin.retencionesGanancias,
          totalAmount: fin.totalAmount,
          notes: mergedNotes,
          userId: req.user.id,
        },
        include: {
          supplier: { select: { id: true, nombre: true } },
          user: { select: { id: true, nombre: true } },
          assignedUser: { select: { id: true, nombre: true } },
        },
      });

      res.status(201).json(created);
      if (created.supplierId) {
        autoSyncFn(`invoice:${created.id}`, () => pushInvoiceFn(created.id));
      }
      await auditLogger(req, {
        action: 'CREATE',
        entityType: 'INVOICE',
        entityId: created.id,
        entityLabel: created.number,
        summary: `${req.user.nombre} cargó factura de Gastos Generales ${created.number} asignada a ${userCheck.user.nombre} (${created.currency} ${created.totalAmount})`,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async function createGeneralExpense(req, res) {
    try {
      const parsed = createExpenseSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
      }

      const d = parsed.data;
      const userCheck = await validateAssignedUser(d.assignedUserId);
      if (!userCheck.ok) {
        return res.status(400).json({ error: userCheck.error });
      }

      const created = await prismaClient.projectExpense.create({
        data: {
          projectId: null,
          assignedUserId: userCheck.user.id,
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
          assignedUser: { select: { id: true, nombre: true } },
          supplier: { select: { id: true, nombre: true } },
        },
      });

      res.status(201).json(created);
      await auditLogger(req, {
        action: 'CREATE',
        entityType: 'EXPENSE',
        entityId: created.id,
        entityLabel: created.description,
        summary: `${req.user.nombre} registró gasto general sin factura "${created.description}" asignado a ${userCheck.user.nombre} (${created.currency} ${created.amount})`,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  return { createGeneralInvoice, createGeneralExpense };
}

const defaultGeneralHandlers = createGeneralFinanceHandlers();
export const { createGeneralInvoice, createGeneralExpense } = defaultGeneralHandlers;
