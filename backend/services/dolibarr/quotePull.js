import prisma from '../../lib/prisma.js';
import { round2 } from '../../lib/pricing.js';
import { hydrateProjectFromQuote } from '../../lib/projectQuoteSyncHelper.js';
import { dolibarrFetchAllPages, dolibarrRequest, fromUnixSeconds } from './client.js';

export function mapDolibarrProposalStatus(remote) {
  const statut = Number(remote?.statut ?? remote?.status ?? 0);
  if (statut === 2 || statut === 4) return 'APPROVED';
  if (statut === 3) return 'REJECTED';
  if (statut === 1) return 'SENT';
  return 'DRAFT';
}

function stripHtml(text) {
  return String(text || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();
}

export function mapDolibarrProposalLine(
  line,
  idx,
  { currency = 'USD', exchangeRate = 1, productByDolibarrId, serviceByDolibarrId } = {},
) {
  const fkProduct = Number(line?.fk_product) || null;
  const matchedProduct = fkProduct ? productByDolibarrId?.get(fkProduct) : null;
  const matchedService = fkProduct ? serviceByDolibarrId?.get(fkProduct) : null;

  let itemType = 'EXTRA';
  let productId = null;
  let serviceId = null;
  if (matchedProduct) {
    itemType = 'PRODUCT';
    productId = matchedProduct.id;
  } else if (matchedService) {
    itemType = 'SERVICE';
    serviceId = matchedService.id;
  } else if (Number(line?.product_type) === 1) {
    itemType = 'SERVICE';
  }

  const cantidad = Math.max(parseInt(line?.qty, 10) || 1, 1);
  const precioUnitario = round2(
    Number(
      currency === 'ARS'
        ? (line?.multicurrency_subprice ?? line?.subprice ?? 0)
        : (line?.subprice ?? 0),
    ),
  );
  const descuentoPct = round2(Number(line?.remise_percent) || 0);
  const ivaPct = round2(Number(line?.tva_tx ?? 21));

  const rawSubtotal = Number(
    currency === 'ARS' ? (line?.multicurrency_total_ht ?? line?.total_ht) : line?.total_ht,
  );
  const subtotal = Number.isFinite(rawSubtotal)
    ? round2(rawSubtotal)
    : round2(precioUnitario * cantidad * (1 - descuentoPct / 100));

  const rawIva = Number(
    currency === 'ARS' ? (line?.multicurrency_total_tva ?? line?.total_tva) : line?.total_tva,
  );
  const ivaAmount = Number.isFinite(rawIva) ? round2(rawIva) : round2(subtotal * (ivaPct / 100));

  const rawTotal = Number(
    currency === 'ARS' ? (line?.multicurrency_total_ttc ?? line?.total_ttc) : line?.total_ttc,
  );
  const totalLinea = Number.isFinite(rawTotal) ? round2(rawTotal) : round2(subtotal + ivaAmount);

  const safeRate = currency === 'ARS' ? Math.max(Number(exchangeRate) || 1, 1) : 1;
  const precioReferenciaUsd = round2(precioUnitario / safeRate);

  const rawDesc = stripHtml(
    line?.desc || line?.description || line?.libelle || line?.product_label,
  );
  const descripcion = rawDesc || `Ítem Dolibarr #${idx + 1}`;
  const codigo = String(
    line?.ref ||
      line?.product_ref ||
      matchedProduct?.codigo ||
      matchedService?.codigo ||
      `DOL-L${idx + 1}`,
  ).trim();

  return {
    itemType,
    productId,
    serviceId,
    codigo,
    descripcion,
    marca: null,
    unidad: matchedService?.unidad || 'u',
    optionGroup: null,
    costoBaseUsd: Number(matchedProduct?.costoBaseUsd ?? matchedService?.costoBaseUsd ?? 0),
    referenceMarkupPct: null,
    precioReferenciaUsd,
    precioUnitario,
    descuentoPct,
    ivaPct,
    ivaAmount,
    cantidad,
    subtotal,
    totalLinea,
  };
}

export async function pullQuotesFromDolibarr({ userId }) {
  const [config, clients, products, services, projects, existingQuotes] = await Promise.all([
    prisma.systemConfig.findUnique({ where: { id: 1 } }),
    prisma.client.findMany({
      where: { dolibarrId: { not: null } },
      select: { id: true, dolibarrId: true },
    }),
    prisma.product.findMany({
      where: { dolibarrId: { not: null } },
      select: { id: true, dolibarrId: true, codigo: true, costoBaseUsd: true },
    }),
    prisma.serviceItem.findMany({
      where: { dolibarrId: { not: null } },
      select: { id: true, dolibarrId: true, codigo: true, unidad: true, costoBaseUsd: true },
    }),
    prisma.project.findMany({
      where: { deletedAt: null, dolibarrId: { not: null } },
      select: { id: true, dolibarrId: true, quoteId: true },
    }),
    prisma.quote.findMany({
      select: { id: true, numero: true, dolibarrId: true },
    }),
  ]);

  const remoteProposals = await dolibarrFetchAllPages('/proposals', {
    limit: 200,
    query: { sortfield: 't.rowid', sortorder: 'DESC' },
  });

  const defaultUsdRate = config?.defaultUsdRate || 1200;
  const clientByDolibarrId = new Map(clients.map((c) => [c.dolibarrId, c]));
  const productByDolibarrId = new Map(products.map((p) => [p.dolibarrId, p]));
  const serviceByDolibarrId = new Map(services.map((s) => [s.dolibarrId, s]));
  const projectByDolibarrId = new Map(projects.map((p) => [p.dolibarrId, p]));
  const quoteByDolibarrId = new Map(
    existingQuotes.filter((q) => q.dolibarrId != null).map((q) => [q.dolibarrId, q]),
  );
  const quoteByNumero = new Map(existingQuotes.map((q) => [q.numero, q]));

  let created = 0;
  let updated = 0;
  const errors = [];
  const now = new Date();

  for (const rp of remoteProposals) {
    const dolibarrId = Number(rp?.id);
    if (!dolibarrId || Number.isNaN(dolibarrId)) continue;

    try {
      const refClientClean = String(rp.ref_client || '')
        .replace(/\s+v\d+$/i, '')
        .trim();
      const remoteRef = String(rp.ref || '').trim();

      const existing =
        quoteByDolibarrId.get(dolibarrId) ||
        (refClientClean ? quoteByNumero.get(refClientClean) : null) ||
        (remoteRef ? quoteByNumero.get(remoteRef) : null);

      const status = mapDolibarrProposalStatus(rp);
      const fkProject = Number(rp.fk_project) || null;
      const linkedProject = fkProject ? projectByDolibarrId.get(fkProject) : null;
      const currency = rp.multicurrency_code === 'ARS' ? 'ARS' : 'USD';
      const exchangeRate = currency === 'ARS' ? defaultUsdRate : 1;

      let remoteLines = Array.isArray(rp.lines) ? rp.lines : [];
      if (remoteLines.length === 0) {
        try {
          const detail = await dolibarrRequest(`/proposals/${dolibarrId}`);
          if (Array.isArray(detail?.lines)) remoteLines = detail.lines;
        } catch {
          // Mantiene líneas vacías si no está disponible el detalle
        }
      }

      const publicNotes = stripHtml(rp.note_public);
      const privateNotes = stripHtml(rp.note_private);
      const inferredProjectName =
        (remoteRef && !remoteRef.startsWith('(PROV') ? remoteRef : '') ||
        publicNotes
          .split(/\r?\n/)
          .find((l) => l.trim())
          ?.trim() ||
        remoteRef ||
        `Presupuesto Dolibarr #${dolibarrId}`;

      if (existing) {
        const localItems = await prisma.quoteItem.findMany({
          where: { quoteId: existing.id },
          select: { id: true, codigo: true },
        });
        const isPlaceholderOnly =
          localItems.length === 0 || (localItems.length === 1 && localItems[0].codigo === 'DOL-L1');
        const shouldReplaceItems =
          remoteLines.length > 0 && (isPlaceholderOnly || localItems.length < remoteLines.length);

        const updateData = {
          dolibarrId,
          dolibarrSyncedAt: now,
          status,
          ...(existing.numero?.startsWith('DOL-PR-') &&
          refClientClean &&
          !quoteByNumero.has(refClientClean)
            ? { numero: refClientClean, projectName: inferredProjectName }
            : {}),
        };

        if (shouldReplaceItems) {
          const mappedItems = remoteLines.map((line, idx) =>
            mapDolibarrProposalLine(line, idx, {
              currency,
              exchangeRate,
              productByDolibarrId,
              serviceByDolibarrId,
            }),
          );
          updateData.subtotal = round2(
            Number(currency === 'ARS' ? (rp.multicurrency_total_ht ?? rp.total_ht) : rp.total_ht) ||
              mappedItems.reduce((acc, it) => acc + it.subtotal, 0),
          );
          updateData.totalIva = round2(
            Number(
              currency === 'ARS' ? (rp.multicurrency_total_tva ?? rp.total_tva) : rp.total_tva,
            ) || mappedItems.reduce((acc, it) => acc + it.ivaAmount, 0),
          );
          updateData.total = round2(
            Number(
              currency === 'ARS' ? (rp.multicurrency_total_ttc ?? rp.total_ttc) : rp.total_ttc,
            ) || updateData.subtotal + updateData.totalIva,
          );
          await prisma.$transaction([
            prisma.quoteItem.deleteMany({ where: { quoteId: existing.id } }),
            prisma.quote.update({
              where: { id: existing.id },
              data: { ...updateData, items: { create: mappedItems } },
            }),
          ]);
        } else {
          await prisma.quote.update({
            where: { id: existing.id },
            data: updateData,
          });
        }
        quoteByDolibarrId.set(dolibarrId, existing);
        if (linkedProject && (!linkedProject.quoteId || linkedProject.quoteId === existing.id)) {
          await hydrateProjectFromQuote(linkedProject.id, existing.id, {
            importMaterials: true,
            createDefaultPhases: true,
            updateBudget: false,
          });
          linkedProject.quoteId = existing.id;
        }
        updated += 1;
        continue;
      }

      const mappedItems =
        remoteLines.length > 0
          ? remoteLines.map((line, idx) =>
              mapDolibarrProposalLine(line, idx, {
                currency,
                exchangeRate,
                productByDolibarrId,
                serviceByDolibarrId,
              }),
            )
          : [
              mapDolibarrProposalLine(
                {
                  desc:
                    stripHtml(rp.note_public) || `Presupuesto importado ${remoteRef || dolibarrId}`,
                  subprice: Number(rp.total_ht || 0),
                  total_ht: Number(rp.total_ht || 0),
                  total_tva: Number(rp.total_tva || 0),
                  total_ttc: Number(rp.total_ttc || 0),
                  tva_tx: 21,
                  qty: 1,
                },
                0,
                { currency, exchangeRate, productByDolibarrId, serviceByDolibarrId },
              ),
            ];

      const subtotal = round2(
        Number(currency === 'ARS' ? (rp.multicurrency_total_ht ?? rp.total_ht) : rp.total_ht) ||
          mappedItems.reduce((acc, it) => acc + it.subtotal, 0),
      );
      const totalIva = round2(
        Number(currency === 'ARS' ? (rp.multicurrency_total_tva ?? rp.total_tva) : rp.total_tva) ||
          mappedItems.reduce((acc, it) => acc + it.ivaAmount, 0),
      );
      const total = round2(
        Number(currency === 'ARS' ? (rp.multicurrency_total_ttc ?? rp.total_ttc) : rp.total_ttc) ||
          subtotal + totalIva,
      );

      let numero =
        refClientClean && !quoteByNumero.has(refClientClean)
          ? refClientClean
          : remoteRef && !remoteRef.startsWith('(PROV') && !quoteByNumero.has(remoteRef)
            ? remoteRef
            : `DOL-PR-${dolibarrId}`;
      if (quoteByNumero.has(numero)) {
        numero = `DOL-PR-${dolibarrId}-${Date.now().toString().slice(-4)}`;
      }

      const localClient = rp.socid ? clientByDolibarrId.get(Number(rp.socid)) : null;
      const validUntil = fromUnixSeconds(rp.fin_validite);

      const createdQuote = await prisma.quote.create({
        data: {
          numero,
          version: 1,
          status,
          documentType: 'PRESUPUESTO',
          modalidad: 'IOTEC',
          currency,
          exchangeRate,
          projectName: inferredProjectName,
          projectDescription: publicNotes || null,
          notes: privateNotes || null,
          validUntil,
          subtotal,
          totalIva,
          total,
          dolibarrId,
          dolibarrSyncedAt: now,
          clientId: localClient?.id ?? null,
          userId,
          items: { create: mappedItems },
        },
        select: { id: true, numero: true, dolibarrId: true },
      });

      quoteByDolibarrId.set(dolibarrId, createdQuote);
      quoteByNumero.set(createdQuote.numero, createdQuote);

      if (linkedProject && !linkedProject.quoteId) {
        await hydrateProjectFromQuote(linkedProject.id, createdQuote.id, {
          importMaterials: true,
          createDefaultPhases: true,
          updateBudget: false,
        });
        linkedProject.quoteId = createdQuote.id;
      }

      created += 1;
    } catch (err) {
      errors.push({ ref: rp.ref || String(dolibarrId), error: err.message });
    }
  }

  return { fetched: remoteProposals.length, created, updated, errors };
}
