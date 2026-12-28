import prisma from '../../lib/prisma.js';
import {
  dolibarrFetchAllPages,
  dolibarrRequest,
  sanitizeForLatin1,
  toUnixSeconds,
} from './client.js';
import { pushClientToDolibarr, pushSupplierToDolibarr } from './thirdparties.js';
import { pushInvoiceAttachmentToDolibarr, syncDolibarrInvoicePaymentStatus } from './documents.js';

async function findDolibarrProductByRef(ref) {
  if (!ref) return null;
  try {
    const found = await dolibarrRequest(`/products/ref/${encodeURIComponent(ref)}`);
    const id = Number(found?.id);
    return id && !Number.isNaN(id) ? id : null;
  } catch {
    return null;
  }
}

export async function pushProductToDolibarr(productId) {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw new Error('Producto no encontrado.');

  const payload = {
    type: 0,
    ref: sanitizeForLatin1(product.codigo),
    label: sanitizeForLatin1(product.descripcion),
    cost_price: Number(product.costoBaseUsd) || 0,
    price: Number(product.precioPmp || product.costoBaseUsd) || 0,
    tva_tx: Number(product.iva) || 21,
    status: product.activo ? 1 : 0,
    status_buy: product.activo ? 1 : 0,
  };

  let dolibarrId = product.dolibarrId;
  if (!dolibarrId) {
    dolibarrId = await findDolibarrProductByRef(payload.ref);
  }
  if (dolibarrId) {
    await dolibarrRequest(`/products/${dolibarrId}`, { method: 'PUT', body: payload });
  } else {
    const createdId = await dolibarrRequest('/products', { method: 'POST', body: payload });
    dolibarrId = Number(createdId?.id ?? createdId);
    if (!dolibarrId || Number.isNaN(dolibarrId)) {
      throw new Error('Dolibarr no devolvió un ID válido al crear el producto.');
    }
  }

  await prisma.product.update({
    where: { id: product.id },
    data: { dolibarrId, dolibarrSyncedAt: new Date() },
  });

  return { productId: product.id, dolibarrId };
}

export async function pushServiceToDolibarr(serviceId) {
  const service = await prisma.serviceItem.findUnique({ where: { id: serviceId } });
  if (!service) throw new Error('Servicio no encontrado.');

  const payload = {
    type: 1,
    ref: sanitizeForLatin1(service.codigo),
    label: sanitizeForLatin1(service.descripcion),
    cost_price: Number(service.costoBaseUsd) || 0,
    price: Number(service.costoBaseUsd) || 0,
    tva_tx: Number(service.iva) || 21,
    status: service.activo ? 1 : 0,
  };

  let dolibarrId = service.dolibarrId;
  if (!dolibarrId) {
    dolibarrId = await findDolibarrProductByRef(payload.ref);
  }
  if (dolibarrId) {
    await dolibarrRequest(`/products/${dolibarrId}`, { method: 'PUT', body: payload });
  } else {
    const createdId = await dolibarrRequest('/products', { method: 'POST', body: payload });
    dolibarrId = Number(createdId?.id ?? createdId);
    if (!dolibarrId || Number.isNaN(dolibarrId)) {
      throw new Error('Dolibarr no devolvió un ID válido al crear el servicio.');
    }
  }

  await prisma.serviceItem.update({
    where: { id: service.id },
    data: { dolibarrId, dolibarrSyncedAt: new Date() },
  });

  return { serviceId: service.id, dolibarrId };
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const chunk = items.slice(i, i + concurrency);
    const settled = await Promise.all(chunk.map((item) => worker(item)));
    results.push(...settled);
  }
  return results;
}

export async function pushAllCatalogToDolibarr({ batchSize = 150, concurrency = 6 } = {}) {
  const [products, services, totalProductsCount, totalServicesCount] = await Promise.all([
    prisma.product.findMany({
      where: { activo: true, dolibarrId: null },
      select: { id: true, codigo: true },
      orderBy: { id: 'asc' },
    }),
    prisma.serviceItem.findMany({
      where: { activo: true, dolibarrId: null },
      select: { id: true, codigo: true },
      orderBy: { id: 'asc' },
    }),
    prisma.product.count({ where: { activo: true } }),
    prisma.serviceItem.count({ where: { activo: true } }),
  ]);

  const queue = [
    ...products.map((p) => ({ type: 'PRODUCT', id: p.id, codigo: p.codigo })),
    ...services.map((s) => ({ type: 'SERVICE', id: s.id, codigo: s.codigo })),
  ];
  const batch = queue.slice(0, Math.max(1, batchSize));
  const remaining = Math.max(0, queue.length - batch.length);

  let productsPushed = 0;
  let servicesPushed = 0;
  const errors = [];

  await runWithConcurrency(batch, concurrency, async (entry) => {
    try {
      if (entry.type === 'PRODUCT') {
        await pushProductToDolibarr(entry.id);
        productsPushed += 1;
      } else {
        await pushServiceToDolibarr(entry.id);
        servicesPushed += 1;
      }
    } catch (err) {
      errors.push({ type: entry.type, codigo: entry.codigo, error: err.message });
    }
  });

  return {
    productsTotal: totalProductsCount,
    productsPushed,
    servicesTotal: totalServicesCount,
    servicesPushed,
    pendingBeforeBatch: queue.length,
    remaining,
    errors,
  };
}

export async function pullCatalogFromDolibarr(userId) {
  const remoteItems = await dolibarrFetchAllPages('/products', {
    limit: 200,
    query: { sortfield: 't.rowid', sortorder: 'ASC' },
  });

  let productsCreated = 0;
  let productsUpdated = 0;
  let servicesCreated = 0;
  let servicesUpdated = 0;
  let importBatchId = null;
  const now = new Date();

  for (const item of remoteItems) {
    const dolibarrId = Number(item.id);
    const codigo = sanitizeForLatin1(item.ref || '');
    const descripcion = sanitizeForLatin1(item.label || item.description || '');
    if (!dolibarrId || !codigo || !descripcion) continue;

    const isService = Number(item.type) === 1;
    const cost = Number(item.cost_price) || Number(item.price) || 0;
    const price = Number(item.price) || cost;
    const iva = Number(item.tva_tx) || 21;

    if (isService) {
      let local = await prisma.serviceItem.findUnique({ where: { dolibarrId } });
      if (!local) local = await prisma.serviceItem.findUnique({ where: { codigo } });

      if (local) {
        await prisma.serviceItem.update({
          where: { id: local.id },
          data: { dolibarrId, dolibarrSyncedAt: now },
        });
        servicesUpdated += 1;
      } else {
        await prisma.serviceItem.create({
          data: {
            codigo,
            descripcion,
            tipo: 'INGENIERIA',
            costoBaseUsd: cost,
            iva,
            unidad: 'servicio',
            dolibarrId,
            dolibarrSyncedAt: now,
          },
        });
        servicesCreated += 1;
      }
    } else {
      let local = await prisma.product.findUnique({ where: { dolibarrId } });
      if (!local) local = await prisma.product.findFirst({ where: { codigo } });

      if (local) {
        await prisma.product.update({
          where: { id: local.id },
          data: { dolibarrId, dolibarrSyncedAt: now },
        });
        productsUpdated += 1;
      } else {
        if (!importBatchId) {
          const batch = await prisma.importBatch.create({
            data: {
              filename: 'DOLIBARR_SYNC',
              proveedor: 'DOLIBARR',
              status: 'SUCCESS',
              totalRows: remoteItems.length,
              userId,
            },
          });
          importBatchId = batch.id;
        }
        await prisma.product.create({
          data: {
            codigo,
            descripcion,
            proveedor: 'DOLIBARR',
            costoBaseUsd: cost,
            precioPmp: price,
            iva,
            importBatchId,
            dolibarrId,
            dolibarrSyncedAt: now,
          },
        });
        productsCreated += 1;
      }
    }
  }

  return {
    fetched: remoteItems.length,
    productsCreated,
    productsUpdated,
    servicesCreated,
    servicesUpdated,
  };
}

export async function pushInvoiceToDolibarr(invoiceId) {
  const invoice = await prisma.projectInvoice.findUnique({
    where: { id: invoiceId },
    include: {
      project: { include: { client: true } },
      supplier: true,
      assignedUser: { select: { id: true, nombre: true } },
    },
  });
  if (!invoice || invoice.deletedAt) throw new Error('Factura no encontrada.');

  const scopeLabel =
    invoice.project?.code ||
    `Gastos Generales${invoice.assignedUser?.nombre ? ` - ${invoice.assignedUser.nombre}` : ''}`;
  const notePrivate = [
    invoice.assignedUser?.nombre ? `Asignado a: ${invoice.assignedUser.nombre}` : '',
    invoice.notes || '',
  ]
    .filter(Boolean)
    .join('\n');

  let dolibarrId = invoice.dolibarrId;
  let remoteDoc = null;
  const projectDolibarrId = invoice.project?.dolibarrId ?? null;
  const dateSec = toUnixSeconds(invoice.issueDate) || Math.floor(Date.now() / 1000);
  const dueSec = toUnixSeconds(invoice.dueDate);
  const baseEndpoint = invoice.direction === 'EMITIDA' ? '/invoices' : '/supplierinvoices';

  const invoiceLines =
    Array.isArray(invoice.ivaBreakdown) && invoice.ivaBreakdown.length > 0
      ? invoice.ivaBreakdown.filter((l) => Number(l.netAmount) > 0)
      : [{ ratePct: Number(invoice.ivaRatePct) || 0, netAmount: Number(invoice.netAmount) || 0 }];

  if (invoice.direction === 'EMITIDA') {
    const client = invoice.project?.client;
    if (!client) throw new Error('La factura emitida requiere un cliente en el proyecto.');
    let clientDolibarrId = client.dolibarrId;
    if (!clientDolibarrId) {
      const syncedClient = await pushClientToDolibarr(client.id);
      clientDolibarrId = syncedClient.dolibarrId;
    }

    const payload = {
      socid: clientDolibarrId,
      date: dateSec,
      ...(dueSec ? { date_lim_reglement: dueSec } : {}),
      ref_client: sanitizeForLatin1(invoice.number),
      note_private: sanitizeForLatin1(notePrivate),
      multicurrency_code: invoice.currency === 'ARS' ? 'ARS' : 'USD',
      ...(projectDolibarrId ? { fk_project: projectDolibarrId } : {}),
    };

    if (dolibarrId) {
      remoteDoc = await dolibarrRequest(`${baseEndpoint}/${dolibarrId}`);
      if (Number(remoteDoc?.statut ?? remoteDoc?.status) === 0) {
        await dolibarrRequest(`${baseEndpoint}/${dolibarrId}`, { method: 'PUT', body: payload });
      }
    } else {
      const createdId = await dolibarrRequest(baseEndpoint, { method: 'POST', body: payload });
      dolibarrId = Number(createdId?.id ?? createdId);
      if (!dolibarrId || Number.isNaN(dolibarrId)) {
        throw new Error('Dolibarr no devolvió un ID válido al crear la factura.');
      }
      for (const line of invoiceLines) {
        await dolibarrRequest(`${baseEndpoint}/${dolibarrId}/lines`, {
          method: 'POST',
          body: {
            desc: sanitizeForLatin1(
              `${invoice.invoiceType} ${invoice.number} (${scopeLabel}) - IVA ${line.ratePct}%`,
            ),
            subprice: Number(line.netAmount) || 0,
            qty: 1,
            tva_tx: Number(line.ratePct) || 0,
            product_type: 1,
          },
        });
      }
    }
  } else {
    if (!invoice.supplierId || !invoice.supplier) {
      throw new Error(
        'Para enviar una factura recibida a Dolibarr debe tener un proveedor asignado.',
      );
    }
    let supplierDolibarrId = invoice.supplier.dolibarrId;
    if (!supplierDolibarrId) {
      const syncedSup = await pushSupplierToDolibarr(invoice.supplierId);
      supplierDolibarrId = syncedSup.dolibarrId;
    }

    const payload = {
      socid: supplierDolibarrId,
      ref_supplier: sanitizeForLatin1(invoice.number),
      date: dateSec,
      ...(dueSec ? { date_echeance: dueSec } : {}),
      note_private: sanitizeForLatin1(notePrivate),
      multicurrency_code: invoice.currency === 'ARS' ? 'ARS' : 'USD',
      ...(projectDolibarrId ? { fk_project: projectDolibarrId } : {}),
    };

    if (dolibarrId) {
      remoteDoc = await dolibarrRequest(`${baseEndpoint}/${dolibarrId}`);
      if (Number(remoteDoc?.statut ?? remoteDoc?.status) === 0) {
        await dolibarrRequest(`${baseEndpoint}/${dolibarrId}`, { method: 'PUT', body: payload });
      }
    } else {
      const createdId = await dolibarrRequest(baseEndpoint, {
        method: 'POST',
        body: payload,
      });
      dolibarrId = Number(createdId?.id ?? createdId);
      if (!dolibarrId || Number.isNaN(dolibarrId)) {
        throw new Error('Dolibarr no devolvió un ID válido al crear la factura de proveedor.');
      }
      for (const line of invoiceLines) {
        await dolibarrRequest(`${baseEndpoint}/${dolibarrId}/lines`, {
          method: 'POST',
          body: {
            desc: sanitizeForLatin1(
              `${invoice.invoiceType} ${invoice.number} (${scopeLabel}) - IVA ${line.ratePct}%`,
            ),
            pu_ht: Number(line.netAmount) || 0,
            qty: 1,
            tva_tx: Number(line.ratePct) || 0,
            product_type: 1,
          },
        });
      }
    }
  }

  await prisma.projectInvoice.update({
    where: { id: invoice.id },
    data: { dolibarrId, dolibarrSyncedAt: new Date() },
  });

  let docSynced = false;
  let docValidated = false;
  let docError = null;
  let paymentSynced = false;
  let paymentAction = null;
  let paymentError = null;
  const freshInv = await prisma.projectInvoice.findUnique({
    where: { id: invoice.id },
    select: { attachmentPath: true, attachmentName: true, attachmentMime: true },
  });
  const attachmentPath = freshInv?.attachmentPath || invoice.attachmentPath;
  if (attachmentPath) {
    try {
      const docRes = await pushInvoiceAttachmentToDolibarr({
        ...invoice,
        ...freshInv,
        attachmentPath,
        dolibarrId,
      });
      docSynced = Boolean(docRes?.synced);
      docValidated = Boolean(docRes?.validated);
      paymentSynced = Boolean(docRes?.paymentSynced);
      paymentAction = docRes?.paymentAction ?? null;
      paymentError = docRes?.paymentError ?? null;
    } catch (err) {
      docError = err.message;
    }
  }

  if (!docSynced && dolibarrId) {
    try {
      const itemEndpoint = `${baseEndpoint}/${dolibarrId}`;
      const docToSync = remoteDoc || (await dolibarrRequest(itemEndpoint));
      const payRes = await syncDolibarrInvoicePaymentStatus({
        endpoint: itemEndpoint,
        dolibarrDoc: docToSync,
        invoiceStatus: invoice.status,
        paymentNotes: invoice.paymentNotes,
        paidAt: invoice.paidAt,
      });
      paymentSynced = payRes.paymentSynced;
      paymentAction = payRes.action;
    } catch (err) {
      paymentError = err.message;
    }
  }

  return {
    invoiceId: invoice.id,
    direction: invoice.direction,
    dolibarrId,
    docSynced,
    docValidated,
    paymentSynced,
    paymentAction,
    ...(docError ? { docError } : {}),
    ...(paymentError ? { paymentError } : {}),
  };
}

export async function pushAllInvoicesToDolibarr() {
  const invoices = await prisma.projectInvoice.findMany({
    where: { deletedAt: null, status: { not: 'ANULADA' } },
    select: { id: true, number: true },
    orderBy: { id: 'asc' },
  });

  let pushed = 0;
  const errors = [];
  for (const inv of invoices) {
    try {
      await pushInvoiceToDolibarr(inv.id);
      pushed += 1;
    } catch (err) {
      errors.push({ invoiceId: inv.id, number: inv.number, error: err.message });
    }
  }
  return { total: invoices.length, pushed, errors };
}
