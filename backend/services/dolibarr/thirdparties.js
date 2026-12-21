import prisma from '../../lib/prisma.js';
import { dolibarrRequest, sanitizeForLatin1, splitFullName } from './client.js';

export async function pushClientToDolibarr(clientId) {
  const client = await prisma.client.findUnique({
    where: { id: clientId },
    include: { contacts: { orderBy: [{ esPrincipal: 'desc' }, { id: 'asc' }] } },
  });
  if (!client) throw new Error('Cliente no encontrado.');

  const tpPayload = {
    name: sanitizeForLatin1(client.nombre),
    idprof1: sanitizeForLatin1(client.cuit || ''),
    address: sanitizeForLatin1(client.direccion || ''),
    phone: sanitizeForLatin1(client.telefono || ''),
    email: sanitizeForLatin1(client.email || ''),
    note_private: sanitizeForLatin1(client.notas || ''),
    client: 1,
    code_client: 'auto',
  };

  let dolibarrId = client.dolibarrId;
  if (dolibarrId) {
    await dolibarrRequest(`/thirdparties/${dolibarrId}`, { method: 'PUT', body: tpPayload });
  } else {
    const createdId = await dolibarrRequest('/thirdparties', { method: 'POST', body: tpPayload });
    dolibarrId = Number(createdId?.id ?? createdId);
    if (!dolibarrId || Number.isNaN(dolibarrId)) {
      throw new Error('Dolibarr no devolvió un ID válido al crear el tercero.');
    }
  }

  const now = new Date();
  await prisma.client.update({
    where: { id: client.id },
    data: { dolibarrId, dolibarrSyncedAt: now },
  });

  let contactsSynced = 0;
  for (const ct of client.contacts || []) {
    const { firstname, lastname } = splitFullName(ct.nombre);
    const ctPayload = {
      socid: dolibarrId,
      lastname,
      firstname,
      poste: sanitizeForLatin1(ct.cargo || ''),
      phone_pro: sanitizeForLatin1(ct.telefono || ''),
      email: sanitizeForLatin1(ct.email || ''),
      note_private: sanitizeForLatin1(ct.notas || ''),
    };

    let ctDolibarrId = ct.dolibarrId;
    if (ctDolibarrId) {
      await dolibarrRequest(`/contacts/${ctDolibarrId}`, { method: 'PUT', body: ctPayload });
    } else {
      const createdCtId = await dolibarrRequest('/contacts', { method: 'POST', body: ctPayload });
      ctDolibarrId = Number(createdCtId?.id ?? createdCtId);
    }

    if (ctDolibarrId && !Number.isNaN(ctDolibarrId)) {
      await prisma.contact.update({
        where: { id: ct.id },
        data: { dolibarrId: ctDolibarrId, dolibarrSyncedAt: now },
      });
      contactsSynced += 1;
    }
  }

  return { clientId: client.id, dolibarrId, contactsSynced };
}

export async function pushAllClientsToDolibarr() {
  const clients = await prisma.client.findMany({
    select: { id: true, nombre: true },
    orderBy: { id: 'asc' },
  });

  let pushed = 0;
  let contactsSynced = 0;
  const errors = [];

  for (const c of clients) {
    try {
      const r = await pushClientToDolibarr(c.id);
      pushed += 1;
      contactsSynced += r.contactsSynced;
    } catch (err) {
      errors.push({ clientId: c.id, nombre: c.nombre, error: err.message });
    }
  }

  return { total: clients.length, pushed, contactsSynced, errors };
}

export async function pullClientsFromDolibarr(ownerId) {
  let thirdparties = [];
  try {
    const res = await dolibarrRequest('/thirdparties', {
      query: { mode: 1, limit: 200, sortfield: 't.rowid', sortorder: 'ASC' },
    });
    if (Array.isArray(res)) thirdparties = res;
  } catch (err) {
    if (!err.message.includes('(404)')) throw err;
  }

  let created = 0;
  let updated = 0;
  let contactsSynced = 0;
  const now = new Date();

  for (const tp of thirdparties) {
    const tpId = Number(tp.id);
    const nombre = sanitizeForLatin1(tp.name || tp.nom || '');
    if (!tpId || !nombre) continue;

    const cuit = sanitizeForLatin1(tp.idprof1 || '') || null;
    const direccion = sanitizeForLatin1(tp.address || '') || null;
    const telefono = sanitizeForLatin1(tp.phone || '') || null;
    const email = sanitizeForLatin1(tp.email || '') || null;

    let local = await prisma.client.findUnique({ where: { dolibarrId: tpId } });
    if (!local && cuit) {
      local = await prisma.client.findFirst({ where: { cuit } });
    }
    if (!local) {
      local = await prisma.client.findFirst({
        where: { nombre: { equals: nombre, mode: 'insensitive' } },
      });
    }

    if (local) {
      local = await prisma.client.update({
        where: { id: local.id },
        data: {
          dolibarrId: tpId,
          dolibarrSyncedAt: now,
          cuit: local.cuit || cuit,
          direccion: local.direccion || direccion,
          telefono: local.telefono || telefono,
          email: local.email || email,
        },
      });
      updated += 1;
    } else {
      local = await prisma.client.create({
        data: {
          nombre,
          cuit,
          direccion,
          telefono,
          email,
          ownerId,
          dolibarrId: tpId,
          dolibarrSyncedAt: now,
        },
      });
      created += 1;
    }

    try {
      const contacts = await dolibarrRequest('/contacts', {
        query: { thirdparty_ids: tpId, limit: 100 },
      });
      if (Array.isArray(contacts)) {
        for (const ct of contacts) {
          const ctId = Number(ct.id);
          const ctName = sanitizeForLatin1(
            [ct.firstname, ct.lastname].filter(Boolean).join(' ') || ct.lastname || '',
          );
          if (!ctId || !ctName) continue;

          const ctEmail = sanitizeForLatin1(ct.email || '') || null;
          const ctPhone = sanitizeForLatin1(ct.phone_pro || ct.phone_mobile || '') || null;
          const ctCargo = sanitizeForLatin1(ct.poste || '') || null;

          let localCt = await prisma.contact.findUnique({ where: { dolibarrId: ctId } });
          if (!localCt && ctEmail) {
            localCt = await prisma.contact.findFirst({
              where: { clientId: local.id, email: ctEmail },
            });
          }
          if (!localCt) {
            localCt = await prisma.contact.findFirst({
              where: { clientId: local.id, nombre: { equals: ctName, mode: 'insensitive' } },
            });
          }

          if (localCt) {
            await prisma.contact.update({
              where: { id: localCt.id },
              data: {
                dolibarrId: ctId,
                dolibarrSyncedAt: now,
                cargo: localCt.cargo || ctCargo,
                telefono: localCt.telefono || ctPhone,
                email: localCt.email || ctEmail,
              },
            });
          } else {
            await prisma.contact.create({
              data: {
                clientId: local.id,
                nombre: ctName,
                cargo: ctCargo,
                telefono: ctPhone,
                email: ctEmail,
                dolibarrId: ctId,
                dolibarrSyncedAt: now,
              },
            });
          }
          contactsSynced += 1;
        }
      }
    } catch {
      // 404 si el tercero no tiene contactos
    }
  }

  return { fetched: thirdparties.length, created, updated, contactsSynced };
}

async function findDolibarrSupplierByName(nombre) {
  const target = sanitizeForLatin1(nombre).toLowerCase();
  if (!target) return null;
  try {
    const list = await dolibarrRequest('/thirdparties', { query: { mode: 4, limit: 200 } });
    if (!Array.isArray(list)) return null;
    const match = list.find(
      (tp) => sanitizeForLatin1(tp.name || tp.nom || '').toLowerCase() === target,
    );
    const id = Number(match?.id);
    return id && !Number.isNaN(id) ? id : null;
  } catch {
    return null;
  }
}

export async function pushSupplierToDolibarr(supplierId) {
  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) throw new Error('Proveedor no encontrado.');

  const payload = {
    name: sanitizeForLatin1(supplier.nombre),
    phone: sanitizeForLatin1(supplier.telefono || ''),
    email: sanitizeForLatin1(supplier.email || ''),
    note_private: sanitizeForLatin1(supplier.notas || ''),
    fournisseur: 1,
    code_fournisseur: 'auto',
  };

  let dolibarrId = supplier.dolibarrId;
  if (!dolibarrId) {
    dolibarrId = await findDolibarrSupplierByName(supplier.nombre);
  }
  if (dolibarrId) {
    await dolibarrRequest(`/thirdparties/${dolibarrId}`, { method: 'PUT', body: payload });
  } else {
    const createdId = await dolibarrRequest('/thirdparties', { method: 'POST', body: payload });
    dolibarrId = Number(createdId?.id ?? createdId);
    if (!dolibarrId || Number.isNaN(dolibarrId)) {
      throw new Error('Dolibarr no devolvió un ID válido al crear el proveedor.');
    }
  }

  await prisma.supplier.update({
    where: { id: supplier.id },
    data: { dolibarrId, dolibarrSyncedAt: new Date() },
  });

  return { supplierId: supplier.id, dolibarrId };
}

export async function pullSuppliersFromDolibarr() {
  let remoteSuppliers = [];
  try {
    const res = await dolibarrRequest('/thirdparties', {
      query: { mode: 4, limit: 200, sortfield: 't.rowid', sortorder: 'ASC' },
    });
    if (Array.isArray(res)) remoteSuppliers = res;
  } catch (err) {
    if (!err.message.includes('(404)')) throw err;
  }

  let created = 0;
  let updated = 0;
  const now = new Date();

  for (const tp of remoteSuppliers) {
    const tpId = Number(tp.id);
    const nombre = sanitizeForLatin1(tp.name || tp.nom || '');
    if (!tpId || !nombre) continue;

    const telefono = sanitizeForLatin1(tp.phone || '') || null;
    const email = sanitizeForLatin1(tp.email || '') || null;
    const notas = sanitizeForLatin1(tp.note_private || '') || null;

    let local = await prisma.supplier.findUnique({ where: { dolibarrId: tpId } });
    if (!local) {
      local = await prisma.supplier.findFirst({
        where: { nombre: { equals: nombre, mode: 'insensitive' } },
      });
    }

    if (local) {
      await prisma.supplier.update({
        where: { id: local.id },
        data: {
          dolibarrId: tpId,
          dolibarrSyncedAt: now,
          telefono: local.telefono || telefono,
          email: local.email || email,
          notas: local.notas || notas,
        },
      });
      updated += 1;
    } else {
      await prisma.supplier.create({
        data: {
          nombre,
          telefono,
          email,
          notas,
          activo: true,
          dolibarrId: tpId,
          dolibarrSyncedAt: now,
        },
      });
      created += 1;
    }
  }

  return { fetched: remoteSuppliers.length, created, updated };
}

export async function pushAllSuppliersToDolibarr() {
  const suppliers = await prisma.supplier.findMany({
    where: { activo: true },
    select: { id: true, nombre: true },
    orderBy: { id: 'asc' },
  });

  let pushed = 0;
  const errors = [];
  for (const s of suppliers) {
    try {
      await pushSupplierToDolibarr(s.id);
      pushed += 1;
    } catch (err) {
      errors.push({ supplierId: s.id, nombre: s.nombre, error: err.message });
    }
  }

  return { total: suppliers.length, pushed, errors };
}
