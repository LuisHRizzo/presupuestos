import fs from 'node:fs/promises';
import prisma from '../../lib/prisma.js';
import { resolveSafeAttachmentPath } from '../../lib/attachmentStorage.js';
import { dolibarrRequest, sanitizeForLatin1 } from './client.js';

export async function uploadDocumentToDolibarr({ modulepart, ref, filename, buffer }) {
  if (!ref) throw new Error('Falta la referencia (ref) del registro en Dolibarr.');
  return dolibarrRequest('/documents/upload', {
    method: 'POST',
    body: {
      filename: sanitizeForLatin1(filename),
      modulepart,
      ref,
      subdir: '',
      filecontent: buffer.toString('base64'),
      fileencoding: 'base64',
      overwriteifexists: 1,
      createdirifnotexists: 1,
    },
  });
}

export async function pushInvoiceAttachmentToDolibarr(invoice) {
  if (!invoice.dolibarrId || !invoice.attachmentPath) {
    return { synced: false, reason: 'Sin ID de Dolibarr o sin adjunto local.' };
  }

  const endpoint =
    invoice.direction === 'EMITIDA'
      ? `/invoices/${invoice.dolibarrId}`
      : `/supplierinvoices/${invoice.dolibarrId}`;
  const modulepart = invoice.direction === 'EMITIDA' ? 'invoice' : 'supplier_invoice';

  const dolibarrDoc = await dolibarrRequest(endpoint);
  const ref = dolibarrDoc?.ref;
  if (!ref) throw new Error('No se pudo obtener la referencia (ref) de la factura en Dolibarr.');

  const absPath = resolveSafeAttachmentPath(invoice.attachmentPath);
  const buffer = await fs.readFile(absPath);

  await uploadDocumentToDolibarr({
    modulepart,
    ref,
    filename: invoice.attachmentName || `factura-${invoice.id}.pdf`,
    buffer,
  });

  await prisma.projectInvoice.update({
    where: { id: invoice.id },
    data: { dolibarrDocSyncedAt: new Date() },
  });

  return { synced: true, modulepart, ref };
}

export async function pushExpenseAttachmentToDolibarr(expense) {
  if (!expense.project?.dolibarrId || !expense.attachmentPath) {
    return { synced: false, reason: 'El proyecto no está en Dolibarr o no hay adjunto.' };
  }

  const dolibarrProj = await dolibarrRequest(`/projects/${expense.project.dolibarrId}`);
  const ref = dolibarrProj?.ref;
  if (!ref) throw new Error('No se pudo obtener la referencia del proyecto en Dolibarr.');

  const absPath = resolveSafeAttachmentPath(expense.attachmentPath);
  const buffer = await fs.readFile(absPath);

  await uploadDocumentToDolibarr({
    modulepart: 'project',
    ref,
    filename: `gasto-${expense.id}-${expense.attachmentName || 'comprobante.pdf'}`,
    buffer,
  });

  await prisma.projectExpense.update({
    where: { id: expense.id },
    data: { dolibarrDocSyncedAt: new Date() },
  });

  return { synced: true, modulepart: 'project', ref };
}
