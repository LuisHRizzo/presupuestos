import prisma from '../../lib/prisma.js';
import { syncDefaultProjectCommissions } from '../../controllers/commissionController.js';
import { DEFAULT_PHASES } from '../../lib/projectHelpers.js';
import { dolibarrRequest, fromUnixSeconds, sanitizeForLatin1, toUnixSeconds } from './client.js';
import { pushClientToDolibarr } from './thirdparties.js';

function mapDolibarrProjectStatus(statut) {
  const s = Number(statut);
  if (s === 0) return 'PLANIFICACION';
  if (s === 2) return 'ENTREGADO';
  return 'EN_OBRA';
}

function buildProjectPrivateNote(project, defaultUsdRate) {
  const fallbackRate =
    Number(project.invoices?.[0]?.exchangeRate || 0) ||
    Number(project.quote?.exchangeRate || 0) ||
    Number(defaultUsdRate || 1200);

  const privateLines = [];
  if (project.commissions?.length) {
    privateLines.push('--- COMISIONES DEL PROYECTO ---');
    for (const c of project.commissions) {
      const name = c.user?.nombre || c.personName || 'Sin nombre';
      const role = c.roleLabel ? ` (${c.roleLabel})` : '';
      const rate =
        c.currency === 'USD'
          ? c.exchangeRate && Number(c.exchangeRate) > 1
            ? Number(c.exchangeRate)
            : fallbackRate
          : 1;
      const arsInfo =
        c.currency === 'USD'
          ? ` | Equiv: ARS ${Math.round((Number(c.commissionAmount) || 0) * rate * 100) / 100} (TC ${rate})`
          : '';
      privateLines.push(
        `- ${name}${role}: ${c.commissionPct}% sobre ${c.currency} ${c.baseAmount} = ${c.currency} ${c.commissionAmount}${arsInfo} [${c.status}]`,
      );
    }
  }
  if (project.expenses?.length) {
    if (privateLines.length) privateLines.push('');
    privateLines.push('--- PAGOS / GASTOS SIN FACTURA ---');
    for (const exp of project.expenses) {
      const dt = new Date(exp.date).toISOString().slice(0, 10);
      const sup = exp.supplier?.nombre ? ` | Prov: ${exp.supplier.nombre}` : '';
      privateLines.push(
        `- ${dt} [${exp.category}]${sup}: ${exp.description} -> ${exp.currency} ${exp.amount}`,
      );
    }
  }
  return privateLines.join('\n');
}

export async function pushProjectToDolibarr(projectId) {
  const [config, project] = await Promise.all([
    prisma.systemConfig.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } }),
    prisma.project.findUnique({
      where: { id: projectId },
      include: {
        client: true,
        quote: { select: { exchangeRate: true } },
        invoices: {
          where: { deletedAt: null, exchangeRate: { gt: 1 } },
          orderBy: [{ issueDate: 'desc' }, { id: 'desc' }],
          take: 1,
          select: { exchangeRate: true },
        },
        commissions: {
          include: { user: { select: { nombre: true } } },
          orderBy: { id: 'asc' },
        },
        expenses: {
          include: { supplier: { select: { nombre: true } } },
          orderBy: { date: 'desc' },
        },
      },
    }),
  ]);
  if (!project || project.deletedAt) throw new Error('Proyecto no encontrado.');
  if (!project.client) throw new Error('El proyecto debe tener un cliente asignado.');

  let clientDolibarrId = project.client.dolibarrId;
  if (!clientDolibarrId) {
    const syncedClient = await pushClientToDolibarr(project.clientId);
    clientDolibarrId = syncedClient.dolibarrId;
  }

  const descParts = [];
  if (project.description) descParts.push(project.description);
  if (project.scope) descParts.push(`Alcance:\n${project.scope}`);

  const privateNote = buildProjectPrivateNote(project, config?.defaultUsdRate);

  const payload = {
    ref: sanitizeForLatin1(project.code),
    title: sanitizeForLatin1(project.name),
    socid: clientDolibarrId,
    description: sanitizeForLatin1(descParts.join('\n\n')),
    ...(privateNote ? { note_private: sanitizeForLatin1(privateNote) } : {}),
    opp_amount: Number(project.budgetAmount) || 0,
    budget_amount: Number(project.budgetAmount) || 0,
    usage_opportunity: 1,
    usage_task: 1,
    ...(toUnixSeconds(project.startDate) ? { date_start: toUnixSeconds(project.startDate) } : {}),
    ...(toUnixSeconds(project.targetEndDate)
      ? { date_end: toUnixSeconds(project.targetEndDate) }
      : {}),
  };

  let dolibarrId = project.dolibarrId;
  const isNew = !dolibarrId;
  if (dolibarrId) {
    await dolibarrRequest(`/projects/${dolibarrId}`, { method: 'PUT', body: payload });
  } else {
    const createdId = await dolibarrRequest('/projects', { method: 'POST', body: payload });
    dolibarrId = Number(createdId?.id ?? createdId);
    if (!dolibarrId || Number.isNaN(dolibarrId)) {
      throw new Error('Dolibarr no devolvió un ID válido al crear el proyecto.');
    }
    if (project.status !== 'PLANIFICACION') {
      try {
        await dolibarrRequest(`/projects/${dolibarrId}/validate`, {
          method: 'POST',
          body: { notrigger: 0 },
        });
      } catch {
        // No bloquear si el proyecto queda en borrador
      }
    }
  }

  await prisma.project.update({
    where: { id: project.id },
    data: { dolibarrId, dolibarrSyncedAt: new Date() },
  });

  return { projectId: project.id, dolibarrId, clientDolibarrId, isNew };
}

export async function pushAllProjectsToDolibarr() {
  const projects = await prisma.project.findMany({
    where: { deletedAt: null },
    select: { id: true, code: true },
    orderBy: { id: 'asc' },
  });

  let pushed = 0;
  const errors = [];
  for (const p of projects) {
    try {
      await pushProjectToDolibarr(p.id);
      pushed += 1;
    } catch (err) {
      errors.push({ projectId: p.id, code: p.code, error: err.message });
    }
  }
  return { total: projects.length, pushed, errors };
}

export async function pullProjectsFromDolibarr(defaultPmId) {
  let remoteProjects = [];
  try {
    const res = await dolibarrRequest('/projects', {
      query: { limit: 200, sortfield: 't.rowid', sortorder: 'ASC' },
    });
    if (Array.isArray(res)) remoteProjects = res;
  } catch (err) {
    if (!err.message.includes('(404)')) throw err;
  }

  let created = 0;
  let updated = 0;
  let restored = 0;
  const skipped = [];
  const now = new Date();

  for (const rp of remoteProjects) {
    const dolibarrId = Number(rp.id);
    const ref = sanitizeForLatin1(rp.ref || '');
    const title = sanitizeForLatin1(rp.title || ref || '');
    if (!dolibarrId || !title) continue;

    const socid = Number(rp.socid || 0);
    if (!socid) {
      skipped.push({ dolibarrId, ref, reason: 'Sin cliente en Dolibarr' });
      continue;
    }

    let localClient = await prisma.client.findUnique({ where: { dolibarrId: socid } });
    if (!localClient) {
      try {
        const tp = await dolibarrRequest(`/thirdparties/${socid}`);
        const tpName = sanitizeForLatin1(tp?.name || tp?.nom || '');
        if (tpName) {
          const existingByName = await prisma.client.findFirst({
            where: { nombre: { equals: tpName, mode: 'insensitive' } },
          });
          if (existingByName) {
            localClient = await prisma.client.update({
              where: { id: existingByName.id },
              data: { dolibarrId: socid, dolibarrSyncedAt: now },
            });
          } else {
            localClient = await prisma.client.create({
              data: {
                nombre: tpName,
                cuit: sanitizeForLatin1(tp.idprof1 || '') || null,
                direccion: sanitizeForLatin1(tp.address || '') || null,
                telefono: sanitizeForLatin1(tp.phone || '') || null,
                email: sanitizeForLatin1(tp.email || '') || null,
                ownerId: defaultPmId,
                dolibarrId: socid,
                dolibarrSyncedAt: now,
              },
            });
          }
        }
      } catch {
        // Si falla buscar tercero, omitir
      }
    }

    if (!localClient) {
      skipped.push({ dolibarrId, ref, reason: `Cliente Dolibarr #${socid} no encontrado` });
      continue;
    }

    const description = sanitizeForLatin1(rp.description || '') || null;
    const startDate = fromUnixSeconds(rp.date_start);
    const targetEndDate = fromUnixSeconds(rp.date_end);
    const budgetAmount = Number(rp.budget_amount) || Number(rp.opp_amount) || 0;

    let localProject = await prisma.project.findUnique({ where: { dolibarrId } });
    if (!localProject && ref) {
      localProject = await prisma.project.findFirst({
        where: { code: { equals: ref, mode: 'insensitive' } },
      });
    }

    if (localProject) {
      const wasDeleted = Boolean(localProject.deletedAt);
      await prisma.project.update({
        where: { id: localProject.id },
        data: {
          dolibarrId,
          dolibarrSyncedAt: now,
          description: localProject.description || description,
          startDate: localProject.startDate || startDate,
          targetEndDate: localProject.targetEndDate || targetEndDate,
          ...(wasDeleted ? { deletedAt: null, deletedById: null, deletionReason: null } : {}),
        },
      });
      if (wasDeleted) {
        await syncDefaultProjectCommissions(localProject.id);
        restored += 1;
      } else {
        updated += 1;
      }
      const phaseCount = await prisma.projectPhase.count({ where: { projectId: localProject.id } });
      if (phaseCount === 0) {
        await prisma.projectPhase.createMany({
          data: DEFAULT_PHASES.map((ph) => ({ ...ph, projectId: localProject.id })),
        });
      }
    } else {
      let code = ref || `DOL-${dolibarrId}`;
      const codeTaken = await prisma.project.findUnique({ where: { code } });
      if (codeTaken) code = `DOL-${dolibarrId}`;

      const createdProj = await prisma.project.create({
        data: {
          code,
          name: title,
          description,
          status: mapDolibarrProjectStatus(rp.status ?? rp.statut),
          clientId: localClient.id,
          pmId: defaultPmId,
          currency: 'USD',
          budgetAmount,
          startDate,
          targetEndDate,
          dolibarrId,
          dolibarrSyncedAt: now,
          phases: { create: DEFAULT_PHASES },
        },
      });
      await syncDefaultProjectCommissions(createdProj.id);
      created += 1;
    }
  }

  return { fetched: remoteProjects.length, created, updated, restored, skipped };
}

export async function pushQuoteToDolibarr(quoteId) {
  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    include: {
      client: true,
      items: { orderBy: { id: 'asc' } },
      projects: { where: { deletedAt: null }, select: { id: true, dolibarrId: true }, take: 1 },
    },
  });
  if (!quote) throw new Error('Presupuesto no encontrado.');
  if (!quote.clientId || !quote.client) {
    throw new Error('El presupuesto debe tener un cliente asignado para enviarlo a Dolibarr.');
  }

  let clientDolibarrId = quote.client.dolibarrId;
  if (!clientDolibarrId) {
    const syncedClient = await pushClientToDolibarr(quote.clientId);
    clientDolibarrId = syncedClient.dolibarrId;
  }

  const linkedProjectDolibarrId = quote.projects?.[0]?.dolibarrId ?? null;
  const noteParts = [];
  if (quote.projectName) noteParts.push(quote.projectName);
  if (quote.projectDescription) noteParts.push(quote.projectDescription);
  if (quote.scope) noteParts.push(`Alcance:\n${quote.scope}`);

  const refClient = quote.version > 1 ? `${quote.numero} v${quote.version}` : quote.numero;
  const payload = {
    socid: clientDolibarrId,
    date: toUnixSeconds(quote.createdAt) || Math.floor(Date.now() / 1000),
    ...(toUnixSeconds(quote.validUntil) ? { fin_validite: toUnixSeconds(quote.validUntil) } : {}),
    ref_client: sanitizeForLatin1(refClient),
    note_public: sanitizeForLatin1(noteParts.join('\n\n')),
    note_private: sanitizeForLatin1(quote.notes || ''),
    multicurrency_code: quote.currency === 'ARS' ? 'ARS' : 'USD',
    ...(linkedProjectDolibarrId ? { fk_project: linkedProjectDolibarrId } : {}),
  };

  let dolibarrId = quote.dolibarrId;
  let linesAdded = 0;

  if (dolibarrId) {
    await dolibarrRequest(`/proposals/${dolibarrId}`, { method: 'PUT', body: payload });
    try {
      const remote = await dolibarrRequest(`/proposals/${dolibarrId}`);
      const remoteLines = Array.isArray(remote?.lines) ? remote.lines : [];
      const remoteStatut = Number(remote?.statut ?? remote?.status ?? 0);
      const localItems = quote.items || [];
      const shouldReplaceLines =
        remoteLines.length === 0 ||
        (remoteStatut === 0 && remoteLines.length !== localItems.length);

      if (shouldReplaceLines && localItems.length > 0) {
        for (const rl of remoteLines) {
          const lineId = Number(rl?.id ?? rl?.rowid);
          if (!lineId) continue;
          try {
            await dolibarrRequest(`/proposals/${dolibarrId}/lines/${lineId}`, { method: 'DELETE' });
          } catch {
            // Ignora si la línea ya fue removida
          }
        }
        for (const item of localItems) {
          const linePayload = {
            desc: sanitizeForLatin1(`${item.codigo ? `[${item.codigo}] ` : ''}${item.descripcion}`),
            subprice: Number(item.precioUnitario) || 0,
            qty: Math.max(parseInt(item.cantidad, 10) || 1, 1),
            tva_tx: Number(item.ivaPct) || 0,
            remise_percent: Number(item.descuentoPct) || 0,
            product_type: item.itemType === 'SERVICE' ? 1 : 0,
          };
          await dolibarrRequest(`/proposals/${dolibarrId}/line`, {
            method: 'POST',
            body: linePayload,
          });
          linesAdded += 1;
        }
      }
    } catch {
      // No bloquear si Dolibarr no permite inspeccionar líneas
    }
  } else {
    const createdId = await dolibarrRequest('/proposals', { method: 'POST', body: payload });
    dolibarrId = Number(createdId?.id ?? createdId);
    if (!dolibarrId || Number.isNaN(dolibarrId)) {
      throw new Error('Dolibarr no devolvió un ID válido al crear el presupuesto.');
    }

    for (const item of quote.items || []) {
      const linePayload = {
        desc: sanitizeForLatin1(`${item.codigo ? `[${item.codigo}] ` : ''}${item.descripcion}`),
        subprice: Number(item.precioUnitario) || 0,
        qty: Math.max(parseInt(item.cantidad, 10) || 1, 1),
        tva_tx: Number(item.ivaPct) || 0,
        remise_percent: Number(item.descuentoPct) || 0,
        product_type: item.itemType === 'SERVICE' ? 1 : 0,
      };
      await dolibarrRequest(`/proposals/${dolibarrId}/line`, { method: 'POST', body: linePayload });
      linesAdded += 1;
    }
  }

  await prisma.quote.update({
    where: { id: quote.id },
    data: { dolibarrId, dolibarrSyncedAt: new Date() },
  });

  return { quoteId: quote.id, dolibarrId, linesAdded, clientDolibarrId };
}

export async function pushAllQuotesToDolibarr() {
  const quotes = await prisma.quote.findMany({
    where: { clientId: { not: null } },
    select: { id: true, numero: true },
    orderBy: { id: 'asc' },
  });

  let pushed = 0;
  const errors = [];
  for (const q of quotes) {
    try {
      await pushQuoteToDolibarr(q.id);
      pushed += 1;
    } catch (err) {
      errors.push({ quoteId: q.id, numero: q.numero, error: err.message });
    }
  }
  return { total: quotes.length, pushed, errors };
}
