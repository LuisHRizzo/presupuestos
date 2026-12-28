import fs from 'node:fs/promises';
import prisma from '../lib/prisma.js';
import { logAudit } from '../lib/audit.js';
import { assertProjectUnlocked } from '../lib/security.js';
import {
  deleteAttachmentFile,
  resolveSafeAttachmentPath,
  saveAttachmentBuffer,
} from '../lib/attachmentStorage.js';
import {
  pushExpenseAttachmentToDolibarr,
  pushInvoiceAttachmentToDolibarr,
} from '../services/dolibarr/documents.js';
import { getDolibarrCredentials } from '../services/dolibarr/client.js';
import { pushInvoiceToDolibarr } from '../services/dolibarrService.js';

async function canReadProjectAttachment(req, projectId) {
  if (req.user?.role === 'ADMIN' || req.user?.role === 'PM') return true;
  if (!projectId) return false;
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      OR: [
        { pmId: req.user.id },
        { tasks: { some: { assigneeId: req.user.id } } },
        { commissions: { some: { userId: req.user.id } } },
      ],
    },
    select: { id: true },
  });
  return Boolean(project);
}

export async function uploadInvoiceAttachment(req, res) {
  try {
    const invoiceId = parseInt(req.params.invoiceId, 10);
    if (Number.isNaN(invoiceId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.projectInvoice.findUnique({ where: { id: invoiceId } });
    if (!existing || existing.deletedAt) {
      return res.status(404).json({ error: 'Factura no encontrada.' });
    }
    if (existing.projectId && !(await assertProjectUnlocked(existing.projectId, res))) return;
    if (!req.file) return res.status(400).json({ error: 'Falta el archivo adjunto.' });

    const saved = await saveAttachmentBuffer('invoices', existing.id, req.file);
    if (existing.attachmentPath) await deleteAttachmentFile(existing.attachmentPath);

    let updated = await prisma.projectInvoice.update({
      where: { id: existing.id },
      data: { ...saved, dolibarrDocSyncedAt: null },
      include: {
        supplier: { select: { id: true, nombre: true } },
        user: { select: { id: true, nombre: true } },
      },
    });

    let dolibarrDocWarning = null;
    try {
      if (updated.dolibarrId) {
        await pushInvoiceAttachmentToDolibarr(updated);
      } else {
        const creds = await getDolibarrCredentials();
        if (creds?.apiKey) {
          const syncRes = await pushInvoiceToDolibarr(updated.id);
          if (syncRes?.docError) dolibarrDocWarning = syncRes.docError;
        }
      }
      updated = await prisma.projectInvoice.findUnique({
        where: { id: existing.id },
        include: {
          supplier: { select: { id: true, nombre: true } },
          user: { select: { id: true, nombre: true } },
        },
      });
    } catch (err) {
      dolibarrDocWarning = err.message;
    }

    await logAudit(req, {
      action: 'UPDATE',
      entityType: 'INVOICE',
      entityId: existing.id,
      entityLabel: existing.number,
      projectId: existing.projectId,
      summary: `${req.user.nombre} adjuntó comprobante "${saved.attachmentName}" a factura ${existing.number}`,
    });

    res.json({ ...updated, ...(dolibarrDocWarning ? { dolibarrDocWarning } : {}) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

export async function downloadInvoiceAttachment(req, res) {
  try {
    const invoiceId = parseInt(req.params.invoiceId, 10);
    if (Number.isNaN(invoiceId)) return res.status(400).json({ error: 'ID inválido.' });

    const invoice = await prisma.projectInvoice.findUnique({ where: { id: invoiceId } });
    if (!invoice || invoice.deletedAt || !invoice.attachmentPath) {
      return res.status(404).json({ error: 'Comprobante no encontrado.' });
    }
    if (!(await canReadProjectAttachment(req, invoice.projectId))) {
      return res.status(403).json({ error: 'Sin permiso para acceder a este adjunto.' });
    }

    const absPath = resolveSafeAttachmentPath(invoice.attachmentPath);
    const buffer = await fs.readFile(absPath);
    res.setHeader('Content-Type', invoice.attachmentMime || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${invoice.attachmentName || `factura-${invoice.id}.pdf`}"`,
    );
    res.send(buffer);
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
}

export async function deleteInvoiceAttachment(req, res) {
  try {
    const invoiceId = parseInt(req.params.invoiceId, 10);
    if (Number.isNaN(invoiceId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.projectInvoice.findUnique({ where: { id: invoiceId } });
    if (!existing || existing.deletedAt) {
      return res.status(404).json({ error: 'Factura no encontrada.' });
    }
    if (existing.projectId && !(await assertProjectUnlocked(existing.projectId, res))) return;

    await deleteAttachmentFile(existing.attachmentPath);
    const updated = await prisma.projectInvoice.update({
      where: { id: invoiceId },
      data: {
        attachmentName: null,
        attachmentMime: null,
        attachmentPath: null,
        attachmentSize: null,
        dolibarrDocSyncedAt: null,
      },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function uploadExpenseAttachment(req, res) {
  try {
    const expenseId = parseInt(req.params.expenseId, 10);
    if (Number.isNaN(expenseId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.projectExpense.findUnique({
      where: { id: expenseId },
      include: { project: { select: { id: true, dolibarrId: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Gasto no encontrado.' });
    if (existing.projectId && !(await assertProjectUnlocked(existing.projectId, res))) return;
    if (!req.file) return res.status(400).json({ error: 'Falta el archivo adjunto.' });

    const saved = await saveAttachmentBuffer('expenses', existing.id, req.file);
    if (existing.attachmentPath) await deleteAttachmentFile(existing.attachmentPath);

    let updated = await prisma.projectExpense.update({
      where: { id: existing.id },
      data: { ...saved, dolibarrDocSyncedAt: null },
      include: {
        project: { select: { id: true, dolibarrId: true } },
        user: { select: { id: true, nombre: true } },
        supplier: { select: { id: true, nombre: true } },
      },
    });

    let dolibarrDocWarning = null;
    if (updated.project?.dolibarrId) {
      try {
        await pushExpenseAttachmentToDolibarr(updated);
        updated = await prisma.projectExpense.findUnique({
          where: { id: existing.id },
          include: {
            user: { select: { id: true, nombre: true } },
            supplier: { select: { id: true, nombre: true } },
          },
        });
      } catch (err) {
        dolibarrDocWarning = err.message;
      }
    }

    await logAudit(req, {
      action: 'UPDATE',
      entityType: 'EXPENSE',
      entityId: existing.id,
      entityLabel: existing.description,
      projectId: existing.projectId,
      summary: `${req.user.nombre} adjuntó comprobante "${saved.attachmentName}" al gasto "${existing.description}"`,
    });

    res.json({ ...updated, ...(dolibarrDocWarning ? { dolibarrDocWarning } : {}) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

export async function downloadExpenseAttachment(req, res) {
  try {
    const expenseId = parseInt(req.params.expenseId, 10);
    if (Number.isNaN(expenseId)) return res.status(400).json({ error: 'ID inválido.' });

    const expense = await prisma.projectExpense.findUnique({ where: { id: expenseId } });
    if (!expense || !expense.attachmentPath) {
      return res.status(404).json({ error: 'Comprobante no encontrado.' });
    }
    if (!(await canReadProjectAttachment(req, expense.projectId))) {
      return res.status(403).json({ error: 'Sin permiso para acceder a este adjunto.' });
    }

    const absPath = resolveSafeAttachmentPath(expense.attachmentPath);
    const buffer = await fs.readFile(absPath);
    res.setHeader('Content-Type', expense.attachmentMime || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${expense.attachmentName || `gasto-${expense.id}.pdf`}"`,
    );
    res.send(buffer);
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
}

export async function deleteExpenseAttachment(req, res) {
  try {
    const expenseId = parseInt(req.params.expenseId, 10);
    if (Number.isNaN(expenseId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.projectExpense.findUnique({ where: { id: expenseId } });
    if (!existing) return res.status(404).json({ error: 'Gasto no encontrado.' });
    if (existing.projectId && !(await assertProjectUnlocked(existing.projectId, res))) return;

    await deleteAttachmentFile(existing.attachmentPath);
    const updated = await prisma.projectExpense.update({
      where: { id: expenseId },
      data: {
        attachmentName: null,
        attachmentMime: null,
        attachmentPath: null,
        attachmentSize: null,
        dolibarrDocSyncedAt: null,
      },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
