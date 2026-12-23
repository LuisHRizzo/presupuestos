import fs from 'node:fs/promises';
import prisma from '../../lib/prisma.js';
import { resolveSafeAttachmentPath } from '../../lib/attachmentStorage.js';
import { dolibarrRequest, sanitizeForLatin1, toUnixSeconds } from './client.js';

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

export async function ensureDolibarrInvoiceValidated({
  endpoint,
  dolibarrDoc,
  invoiceStatus,
  requestFn = dolibarrRequest,
}) {
  const isDraft = Number(dolibarrDoc?.statut ?? dolibarrDoc?.status) === 0;
  if (!isDraft || invoiceStatus === 'ANULADA') {
    return { dolibarrDoc, validated: false };
  }

  await requestFn(`${endpoint}/validate`, {
    method: 'POST',
    body: { notrigger: 0 },
  });

  // Re-fetch so uploadDocumentToDolibarr targets the post-validation ref (not PROV...)
  const refreshed = await requestFn(endpoint);
  return { dolibarrDoc: refreshed || dolibarrDoc, validated: true };
}

async function resolveDolibarrBankAndPaymentMode({ requestFn = dolibarrRequest }) {
  const [banksRaw, ptypesRaw] = await Promise.all([
    requestFn('/bankaccounts'),
    requestFn('/setup/dictionary/payment_types'),
  ]);

  const banks = Array.isArray(banksRaw) ? banksRaw : [];
  const openBanks = banks.filter((b) => Number(b?.status ?? 0) === 0);
  const bankPool = openBanks.length > 0 ? openBanks : banks;
  const bank =
    bankPool.find((b) => /galicia/i.test(`${b?.ref || ''} ${b?.label || ''}`)) ||
    bankPool.find((b) => String(b?.currency_code || '').toUpperCase() === 'ARS') ||
    bankPool[0];

  if (!bank?.id) {
    throw new Error('No hay cuentas bancarias configuradas en Dolibarr para registrar el pago.');
  }

  const ptypes = Array.isArray(ptypesRaw) ? ptypesRaw : [];
  const ptype = ptypes.find((p) => String(p?.code || '').toUpperCase() === 'VIR') || ptypes[0];

  if (!ptype?.id) {
    throw new Error('No hay medios de pago configurados en Dolibarr.');
  }

  return { accountid: Number(bank.id), payment_mode_id: Number(ptype.id) };
}

export async function syncDolibarrInvoicePaymentStatus({
  endpoint,
  dolibarrDoc,
  invoiceStatus,
  paymentNotes = '',
  paidAt = null,
  requestFn = dolibarrRequest,
}) {
  const statut = Number(dolibarrDoc?.statut ?? dolibarrDoc?.status);
  const isPaidRemote = Number(dolibarrDoc?.paye) === 1 || statut === 2;
  const isSupplierInvoice = endpoint.startsWith('/supplierinvoices/');

  if (statut === 0 || invoiceStatus === 'ANULADA') {
    return { paymentSynced: false, action: null };
  }

  if (invoiceStatus === 'PAGADA' && !isPaidRemote) {
    if (isSupplierInvoice) {
      const { accountid, payment_mode_id } = await resolveDolibarrBankAndPaymentMode({
        requestFn,
      });
      const datepaye = toUnixSeconds(paidAt) || Math.floor(Date.now() / 1000);
      await requestFn(`${endpoint}/payments`, {
        method: 'POST',
        body: {
          datepaye,
          payment_mode_id,
          closepaidinvoices: 'yes',
          accountid,
          num_payment: '',
          comment: sanitizeForLatin1(paymentNotes || 'Pago registrado desde IOTEK'),
        },
      });
      return { paymentSynced: true, action: 'supplier_payment' };
    }

    await requestFn(`${endpoint}/settopaid`, {
      method: 'POST',
      body: { close_code: '', close_note: sanitizeForLatin1(paymentNotes || '') },
    });
    return { paymentSynced: true, action: 'settopaid' };
  }

  if (invoiceStatus !== 'PAGADA' && isPaidRemote) {
    if (isSupplierInvoice) {
      return { paymentSynced: false, action: null };
    }
    await requestFn(`${endpoint}/settounpaid`, { method: 'POST', body: {} });
    return { paymentSynced: true, action: 'settounpaid' };
  }

  return { paymentSynced: false, action: null };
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
  const { dolibarrDoc: effectiveDoc, validated } = await ensureDolibarrInvoiceValidated({
    endpoint,
    dolibarrDoc,
    invoiceStatus: invoice.status,
  });
  const ref = effectiveDoc?.ref;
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

  let paymentSynced = false;
  let paymentAction = null;
  let paymentError = null;
  try {
    const payRes = await syncDolibarrInvoicePaymentStatus({
      endpoint,
      dolibarrDoc: effectiveDoc,
      invoiceStatus: invoice.status,
      paymentNotes: invoice.paymentNotes,
      paidAt: invoice.paidAt,
    });
    paymentSynced = payRes.paymentSynced;
    paymentAction = payRes.action;
  } catch (err) {
    paymentError = err.message;
  }

  return {
    synced: true,
    validated,
    paymentSynced,
    paymentAction,
    ...(paymentError ? { paymentError } : {}),
    modulepart,
    ref,
  };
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

export async function pushDeliveryNoteAttachmentToDolibarr(note) {
  if (!note?.project?.dolibarrId || !note?.signedAttachmentPath) {
    return {
      synced: false,
      reason: 'El proyecto no está en Dolibarr o el remito no tiene copia firmada.',
    };
  }

  const dolibarrProj = await dolibarrRequest(`/projects/${note.project.dolibarrId}`);
  const ref = dolibarrProj?.ref;
  if (!ref) throw new Error('No se pudo obtener la referencia del proyecto en Dolibarr.');

  const absPath = resolveSafeAttachmentPath(note.signedAttachmentPath);
  const buffer = await fs.readFile(absPath);

  await uploadDocumentToDolibarr({
    modulepart: 'project',
    ref,
    filename: `remito-${note.numero}-${note.signedAttachmentName || 'firmado.pdf'}`,
    buffer,
  });

  await prisma.deliveryNote.update({
    where: { id: note.id },
    data: { dolibarrDocSyncedAt: new Date() },
  });

  return { synced: true, modulepart: 'project', ref };
}
