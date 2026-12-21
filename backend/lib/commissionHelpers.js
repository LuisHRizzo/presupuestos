import { z } from 'zod';
import prisma from './prisma.js';
import { calcCommissionAmount, calcQuoteCommissionBase, round2 } from './pricing.js';

export const COMMISSION_STATUSES = ['PENDIENTE', 'PARCIAL', 'PAGADA'];

export const upsertCommissionSchema = z
  .object({
    userId: z.coerce.number().int().positive().nullable().optional(),
    personName: z.string().trim().min(2, 'Nombre requerido').max(120).nullable().optional(),
    roleLabel: z.string().trim().max(80).nullable().optional(),
    commissionPct: z.coerce.number().min(0).max(100).optional(),
    baseAmount: z.coerce.number().min(0).optional(),
    currency: z.enum(['USD', 'ARS']).optional(),
    exchangeRate: z.coerce.number().positive().nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((d) => Boolean(d.userId) || Boolean(d.personName), {
    message: 'Debés seleccionar un usuario o ingresar el nombre de la persona.',
  });

export const updateCommissionSchema = z.object({
  personName: z.string().trim().min(2).max(120).nullable().optional(),
  roleLabel: z.string().trim().max(80).nullable().optional(),
  status: z.enum(COMMISSION_STATUSES).optional(),
  commissionPct: z.coerce.number().min(0).max(100).optional(),
  baseAmount: z.coerce.number().min(0).optional(),
  paidAmount: z.coerce.number().min(0).optional(),
  exchangeRate: z.coerce.number().positive().nullable().optional(),
  paidAt: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null || val.trim() === '') return null;
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? 'INVALID' : d;
    })
    .refine((v) => v !== 'INVALID', { message: 'Formato de fecha inválido.' }),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const commissionInclude = {
  user: {
    select: { id: true, nombre: true, email: true, role: true, commissionPct: true },
  },
  project: {
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      currency: true,
      budgetAmount: true,
      client: { select: { id: true, nombre: true } },
      quote: { select: { id: true, numero: true, version: true, exchangeRate: true } },
      invoices: {
        where: { deletedAt: null, exchangeRate: { gt: 1 } },
        orderBy: [{ issueDate: 'desc' }, { id: 'desc' }],
        take: 1,
        select: { exchangeRate: true },
      },
    },
  },
};

export function resolveCommissionExchangeRate(c, defaultUsdRate = 1200) {
  if (c.exchangeRate && Number(c.exchangeRate) > 1) return Number(c.exchangeRate);
  const invRate = Number(c.project?.invoices?.[0]?.exchangeRate || 0);
  if (invRate > 1) return invRate;
  const quoteRate = Number(c.project?.quote?.exchangeRate || 0);
  if (quoteRate > 1) return quoteRate;
  return Number(defaultUsdRate) || 1200;
}

/**
 * Sincroniza las comisiones por defecto de un proyecto:
 * - El PM del proyecto (si está activo y tiene commissionPct > 0)
 * - Todos los usuarios activos con commissionOnAllProjects = true y commissionPct > 0
 * Deduplica por (projectId, userId).
 */
export async function syncDefaultProjectCommissions(
  projectId,
  { recalculatePending = false } = {},
) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      pm: { select: { id: true, activo: true, commissionPct: true } },
      quote: { include: { items: true } },
      commissions: true,
    },
  });

  if (!project || project.deletedAt) return { created: 0, updated: 0 };

  const globalUsers = await prisma.user.findMany({
    where: { activo: true, commissionOnAllProjects: true, commissionPct: { gt: 0 } },
    select: { id: true, commissionPct: true },
  });

  // Deduplicar usuarios elegibles preservando rol por defecto
  const eligibleMap = new Map();
  if (project.pm && project.pm.activo && Number(project.pm.commissionPct) > 0) {
    eligibleMap.set(project.pm.id, { pct: Number(project.pm.commissionPct), roleLabel: 'PM' });
  }
  for (const u of globalUsers) {
    if (!eligibleMap.has(u.id)) {
      eligibleMap.set(u.id, { pct: Number(u.commissionPct), roleLabel: 'Encargado de Ventas' });
    }
  }

  const calcBase = project.quote
    ? calcQuoteCommissionBase(project.quote)
    : { currency: project.currency || 'USD', extraBaseAmount: 0 };

  const baseAmount = calcBase.extraBaseAmount;
  const currency = project.quote ? calcBase.currency : project.currency || 'USD';

  const existingByUser = new Map(
    project.commissions.filter((c) => c.userId !== null).map((c) => [c.userId, c]),
  );
  let created = 0;
  let updated = 0;

  for (const [userId, cfg] of eligibleMap.entries()) {
    const existing = existingByUser.get(userId);
    if (!existing) {
      await prisma.projectCommission.create({
        data: {
          projectId: project.id,
          userId,
          roleLabel: cfg.roleLabel,
          commissionPct: cfg.pct,
          baseAmount,
          commissionAmount: calcCommissionAmount(baseAmount, cfg.pct),
          paidAmount: 0,
          currency,
          status: 'PENDIENTE',
        },
      });
      created += 1;
    }
  }

  if (recalculatePending && baseAmount > 0) {
    for (const existing of project.commissions) {
      if (existing.status !== 'PENDIENTE') continue;
      const pct = Number(existing.commissionPct) || 0;
      const nextAmount = calcCommissionAmount(baseAmount, pct);
      if (
        round2(existing.baseAmount) !== round2(baseAmount) ||
        round2(existing.commissionAmount) !== round2(nextAmount)
      ) {
        await prisma.projectCommission.update({
          where: { id: existing.id },
          data: {
            baseAmount,
            commissionAmount: nextAmount,
            currency,
          },
        });
        updated += 1;
      }
    }
  }

  return { created, updated };
}

export function buildCommissionsOverview(items, defaultUsdRate) {
  const totalsByCurrency = {
    USD: { total: 0, paid: 0, pending: 0 },
    ARS: { total: 0, paid: 0, pending: 0 },
  };
  const totalsInArs = { total: 0, paid: 0, pending: 0 };
  const userMap = new Map();

  const enrichedItems = items.map((c) => {
    const cur = c.currency === 'ARS' ? 'ARS' : 'USD';
    const total = Number(c.commissionAmount) || 0;
    const paid = c.status === 'PAGADA' ? total : Number(c.paidAmount) || 0;
    const pending = Math.max(0, total - paid);
    const effectiveExchangeRate =
      cur === 'USD' ? resolveCommissionExchangeRate(c, defaultUsdRate) : 1;
    const commissionAmountArs =
      cur === 'USD' ? round2(total * effectiveExchangeRate) : round2(total);
    const paidAmountArs = cur === 'USD' ? round2(paid * effectiveExchangeRate) : round2(paid);
    const pendingAmountArs =
      cur === 'USD' ? round2(pending * effectiveExchangeRate) : round2(pending);

    totalsByCurrency[cur].total = round2(totalsByCurrency[cur].total + total);
    totalsByCurrency[cur].paid = round2(totalsByCurrency[cur].paid + paid);
    totalsByCurrency[cur].pending = round2(totalsByCurrency[cur].pending + pending);

    totalsInArs.total = round2(totalsInArs.total + commissionAmountArs);
    totalsInArs.paid = round2(totalsInArs.paid + paidAmountArs);
    totalsInArs.pending = round2(totalsInArs.pending + pendingAmountArs);

    const displayName = c.user?.nombre || c.personName || 'Sin nombre';
    const key = c.userId ? `u:${c.userId}` : `ext:${displayName.toLowerCase()}`;

    if (!userMap.has(key)) {
      userMap.set(key, {
        key,
        userId: c.userId ?? null,
        nombre: displayName,
        email: c.user?.email ?? null,
        role: c.user?.role || c.roleLabel || 'EXTERNO',
        count: 0,
        USD: { total: 0, paid: 0, pending: 0 },
        ARS: { total: 0, paid: 0, pending: 0 },
      });
    }
    const uEntry = userMap.get(key);
    uEntry.count += 1;
    uEntry[cur].total = round2(uEntry[cur].total + total);
    uEntry[cur].paid = round2(uEntry[cur].paid + paid);
    uEntry[cur].pending = round2(uEntry[cur].pending + pending);

    return {
      ...c,
      effectiveExchangeRate,
      commissionAmountArs,
      paidAmountArs,
      pendingAmountArs,
    };
  });

  return {
    items: enrichedItems,
    totalsByCurrency,
    totalsInArs,
    summaryByUser: Array.from(userMap.values()).sort((a, b) => a.nombre.localeCompare(b.nombre)),
  };
}
