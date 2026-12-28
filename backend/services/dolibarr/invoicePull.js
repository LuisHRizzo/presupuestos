import prisma from '../../lib/prisma.js';
import { round2 } from '../../lib/pricing.js';
import { dolibarrRequest, fromUnixSeconds } from './client.js';

export function mapDolibarrInvoiceStatus(remote) {
  const statut = Number(remote?.statut ?? remote?.status);
  const paye = Number(remote?.paye ?? 0);
  if (statut === 3) return 'ANULADA';
  if (paye === 1 || statut === 2) return 'PAGADA';
  return 'PENDIENTE';
}

async function fetchDolibarrList(path) {
  try {
    const res = await dolibarrRequest(path);
    return Array.isArray(res) ? res : [];
  } catch (err) {
    if (err.message?.includes('(404)')) return [];
    throw err;
  }
}

export async function pullInvoicesFromDolibarr({ userId, projectId = null }) {
  const [config, projects, suppliers] = await Promise.all([
    prisma.systemConfig.findUnique({ where: { id: 1 } }),
    prisma.project.findMany({
      where: {
        deletedAt: null,
        dolibarrId: { not: null },
        ...(projectId ? { id: projectId } : {}),
      },
      select: { id: true, dolibarrId: true },
    }),
    prisma.supplier.findMany({
      where: { dolibarrId: { not: null } },
      select: { id: true, dolibarrId: true },
    }),
  ]);

  if (projectId && projects.length === 0) {
    throw new Error('El proyecto todavía no está sincronizado con Dolibarr.');
  }

  const defaultUsdRate = config?.defaultUsdRate || 1200;
  const projectByDolibarrId = new Map(projects.map((p) => [p.dolibarrId, p]));
  const supplierByDolibarrId = new Map(suppliers.map((s) => [s.dolibarrId, s]));

  const [customerInvoices, supplierInvoices] = await Promise.all([
    fetchDolibarrList('/invoices?sortfield=t.rowid&sortorder=DESC&limit=500'),
    fetchDolibarrList('/supplierinvoices?sortfield=t.rowid&sortorder=DESC&limit=500'),
  ]);

  const combined = [
    ...customerInvoices.map((raw) => ({ direction: 'EMITIDA', raw })),
    ...supplierInvoices.map((raw) => ({ direction: 'RECIBIDA', raw })),
  ];

  let created = 0;
  let updated = 0;
  let skippedWithoutProject = 0;
  const errors = [];

  for (const { direction, raw } of combined) {
    const fkProject = Number(raw?.fk_project);
    const project = fkProject ? projectByDolibarrId.get(fkProject) : null;
    if (!project) {
      skippedWithoutProject += 1;
      continue;
    }

    const dolibarrId = Number(raw?.id);
    if (!dolibarrId || Number.isNaN(dolibarrId)) continue;

    try {
      const rawNum =
        direction === 'EMITIDA' ? raw.ref_client || raw.ref : raw.ref_supplier || raw.ref;
      const number = String(rawNum || dolibarrId).trim();
      const issueDate = fromUnixSeconds(raw.date) || new Date();
      const dueDate = fromUnixSeconds(raw.date_lim_reglement ?? raw.date_echeance);
      const currency = String(raw.multicurrency_code || '').toUpperCase() === 'USD' ? 'USD' : 'ARS';
      const netAmount = round2(Number(raw.total_ht) || 0);
      const ivaAmount = round2(Number(raw.total_tva) || 0);
      const totalAmount = round2(Number(raw.total_ttc) || netAmount + ivaAmount);
      const ivaRatePct = netAmount > 0 ? round2((ivaAmount / netAmount) * 100) : 21;
      const status = mapDolibarrInvoiceStatus(raw);
      const supplierId =
        direction === 'RECIBIDA' ? (supplierByDolibarrId.get(Number(raw.socid))?.id ?? null) : null;

      let existing = await prisma.projectInvoice.findUnique({
        where: { direction_dolibarrId: { direction, dolibarrId } },
      });
      if (!existing) {
        existing = await prisma.projectInvoice.findFirst({
          where: {
            projectId: project.id,
            direction,
            number,
            dolibarrId: null,
            deletedAt: null,
          },
        });
      }

      if (existing) {
        await prisma.projectInvoice.update({
          where: { id: existing.id },
          data: {
            dolibarrId,
            status,
            paidAt: status === 'PAGADA' ? existing.paidAt || new Date() : existing.paidAt,
            dueDate: dueDate ?? existing.dueDate,
            netAmount,
            ivaAmount,
            ivaRatePct,
            totalAmount,
            ...(supplierId ? { supplierId } : {}),
            ...(existing.deletedAt
              ? { deletedAt: null, deletedById: null, deletionReason: null }
              : {}),
            dolibarrSyncedAt: new Date(),
          },
        });
        updated += 1;
      } else {
        await prisma.projectInvoice.create({
          data: {
            projectId: project.id,
            direction,
            invoiceType: 'FACTURA_A',
            number,
            issueDate,
            dueDate,
            status,
            paidAt: status === 'PAGADA' ? new Date() : null,
            supplierId,
            currency,
            exchangeRate: currency === 'USD' ? defaultUsdRate : 1,
            netAmount,
            ivaRatePct,
            ivaAmount,
            totalAmount,
            notes: raw.note_private || null,
            userId,
            dolibarrId,
            dolibarrSyncedAt: new Date(),
          },
        });
        created += 1;
      }
    } catch (err) {
      errors.push({ dolibarrId, direction, error: err.message });
    }
  }

  return {
    fetched: combined.length,
    created,
    updated,
    skippedWithoutProject,
    errors,
  };
}
