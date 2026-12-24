import { z } from 'zod';
import prisma from '../lib/prisma.js';
import {
  calcCommissionAmount,
  calcQuoteCommissionBase,
  canViewRealCosts,
  getQuoteOptionGroups,
  round2,
} from '../lib/pricing.js';
import { diffFields, logAudit } from '../lib/audit.js';
import {
  COMMISSION_STATUSES,
  buildCommissionsOverview,
  commissionInclude,
  resolveCommissionExchangeRate,
  syncDefaultProjectCommissions,
  updateCommissionSchema,
  upsertCommissionSchema,
} from '../lib/commissionHelpers.js';

export { syncDefaultProjectCommissions };

// ── GET /api/commissions ───────────────────────────────
export async function listCommissions(req, res) {
  try {
    const isAdmin = req.user.role === 'ADMIN';
    const isPrivileged = canViewRealCosts(req.user.role);
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();
    const projectIdParam = req.query.projectId ? parseInt(req.query.projectId, 10) : null;
    const userIdParam = req.query.userId ? parseInt(req.query.userId, 10) : null;
    const isPmProjectView =
      req.user.role === 'PM' && projectIdParam && !Number.isNaN(projectIdParam);

    const projectAccessWhere = isAdmin
      ? {}
      : {
          OR: [
            { pmId: req.user.id },
            { tasks: { some: { assigneeId: req.user.id } } },
            { commissions: { some: { userId: req.user.id } } },
          ],
        };

    const where = {
      project: {
        deletedAt: null,
        ...projectAccessWhere,
        ...(q
          ? {
              OR: [
                { code: { contains: q, mode: 'insensitive' } },
                { name: { contains: q, mode: 'insensitive' } },
                { client: { nombre: { contains: q, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      ...(isAdmin || isPmProjectView
        ? userIdParam && !Number.isNaN(userIdParam)
          ? { userId: userIdParam }
          : {}
        : { userId: req.user.id }),
      ...(COMMISSION_STATUSES.includes(status) ? { status } : {}),
      ...(projectIdParam && !Number.isNaN(projectIdParam) ? { projectId: projectIdParam } : {}),
    };

    const [config, items] = await Promise.all([
      prisma.systemConfig.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } }),
      prisma.projectCommission.findMany({
        where,
        include: commissionInclude,
        orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
      }),
    ]);

    const defaultUsdRate = Number(config?.defaultUsdRate) || 1200;
    const overview = buildCommissionsOverview(items, defaultUsdRate);

    let projectBase = null;
    if (projectIdParam && !Number.isNaN(projectIdParam) && isPrivileged) {
      const project = await prisma.project.findFirst({
        where: { id: projectIdParam, deletedAt: null, ...projectAccessWhere },
        include: {
          quote: { include: { items: true } },
          invoices: {
            where: { deletedAt: null, exchangeRate: { gt: 1 } },
            orderBy: [{ issueDate: 'desc' }, { id: 'desc' }],
            take: 1,
            select: { exchangeRate: true },
          },
        },
      });
      if (project) {
        const base = project.quote
          ? calcQuoteCommissionBase(project.quote)
          : {
              currency: project.currency || 'USD',
              totalCost: 0,
              totalBeforeIotekMarkup: 0,
              extraBaseAmount: 0,
              selectedOptionGroup: null,
              availableOptionGroups: [],
              combineOptionTotals: false,
            };
        const projectRate = resolveCommissionExchangeRate({ project }, defaultUsdRate);
        projectBase = {
          ...base,
          quoteId: project.quote?.id ?? null,
          exchangeRate: projectRate,
        };
      }
    }

    res.json({
      ...overview,
      defaultUsdRate,
      projectBase,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/projects/:id/commissions ─────────────────
export async function upsertProjectCommission(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID de proyecto inválido.' });

    const parsed = upsertCommissionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const { userId, personName, roleLabel, exchangeRate, notes } = parsed.data;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        quote: { include: { items: true } },
        tasks: { select: { assigneeId: true } },
        commissions: { select: { userId: true } },
      },
    });
    if (!project || project.deletedAt) {
      return res.status(404).json({ error: 'Proyecto no encontrado.' });
    }
    if (
      req.user.role !== 'ADMIN' &&
      project.pmId !== req.user.id &&
      !project.tasks.some((t) => t.assigneeId === req.user.id) &&
      !project.commissions.some((c) => c.userId === req.user.id)
    ) {
      return res.status(403).json({ error: 'No tenés permisos sobre este proyecto.' });
    }

    let targetUser = null;
    if (userId) {
      targetUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, nombre: true, commissionPct: true },
      });
      if (!targetUser) {
        return res.status(404).json({ error: 'Usuario no encontrado.' });
      }
    }

    const calcBase = project.quote
      ? calcQuoteCommissionBase(project.quote)
      : { currency: project.currency || 'USD', extraBaseAmount: 0 };

    const pct =
      parsed.data.commissionPct !== undefined
        ? parsed.data.commissionPct
        : Number(targetUser?.commissionPct) || 0;
    const baseAmount =
      parsed.data.baseAmount !== undefined
        ? round2(parsed.data.baseAmount)
        : calcBase.extraBaseAmount;
    const currency = parsed.data.currency || calcBase.currency || project.currency || 'USD';
    const commissionAmount = calcCommissionAmount(baseAmount, pct);

    let record;
    if (targetUser) {
      record = await prisma.projectCommission.upsert({
        where: { projectId_userId: { projectId, userId: targetUser.id } },
        update: {
          commissionPct: pct,
          baseAmount,
          commissionAmount,
          currency,
          ...(exchangeRate !== undefined ? { exchangeRate } : {}),
          ...(roleLabel !== undefined ? { roleLabel: roleLabel || null } : {}),
          ...(notes !== undefined ? { notes } : {}),
        },
        create: {
          projectId,
          userId: targetUser.id,
          roleLabel: roleLabel || null,
          commissionPct: pct,
          baseAmount,
          commissionAmount,
          paidAmount: 0,
          currency,
          exchangeRate: exchangeRate ?? null,
          status: 'PENDIENTE',
          notes: notes ?? null,
        },
        include: commissionInclude,
      });
    } else {
      record = await prisma.projectCommission.create({
        data: {
          projectId,
          userId: null,
          personName: personName.trim(),
          roleLabel: roleLabel || 'Externo',
          commissionPct: pct,
          baseAmount,
          commissionAmount,
          paidAmount: 0,
          currency,
          exchangeRate: exchangeRate ?? null,
          status: 'PENDIENTE',
          notes: notes ?? null,
        },
        include: commissionInclude,
      });
    }

    const displayName = targetUser?.nombre || personName;
    await logAudit(req, {
      action: 'UPSERT',
      entityType: 'PROJECT_COMMISSION',
      entityId: record.id,
      entityLabel: `${project.code} · ${displayName}`,
      projectId,
      summary: `${req.user.nombre} asignó comisión ${pct}% (${currency} ${commissionAmount}) a ${displayName} en ${project.code}`,
    });

    res.status(201).json(record);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PATCH /api/commissions/:id ─────────────────────────
export async function updateCommission(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const parsed = updateCommissionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const existing = await prisma.projectCommission.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, nombre: true } },
        project: { select: { id: true, code: true } },
      },
    });
    if (!existing) return res.status(404).json({ error: 'Comisión no encontrada.' });

    const nextPct =
      parsed.data.commissionPct !== undefined ? parsed.data.commissionPct : existing.commissionPct;
    const nextBase =
      parsed.data.baseAmount !== undefined ? round2(parsed.data.baseAmount) : existing.baseAmount;
    const nextCommissionAmount = calcCommissionAmount(nextBase, nextPct);

    let nextStatus = parsed.data.status ?? existing.status;
    let nextPaidAmount =
      parsed.data.paidAmount !== undefined ? round2(parsed.data.paidAmount) : existing.paidAmount;
    let nextPaidAt = parsed.data.paidAt !== undefined ? parsed.data.paidAt : existing.paidAt;

    if (parsed.data.status === 'PAGADA') {
      if (parsed.data.paidAmount === undefined) nextPaidAmount = nextCommissionAmount;
      if (parsed.data.paidAt === undefined || !nextPaidAt) nextPaidAt = new Date();
    } else if (parsed.data.status === 'PENDIENTE') {
      nextPaidAmount = 0;
      nextPaidAt = null;
    } else if (parsed.data.paidAmount !== undefined && parsed.data.status === undefined) {
      if (nextPaidAmount >= nextCommissionAmount && nextCommissionAmount > 0) {
        nextStatus = 'PAGADA';
        if (!nextPaidAt) nextPaidAt = new Date();
      } else if (nextPaidAmount > 0) {
        nextStatus = 'PARCIAL';
      } else {
        nextStatus = 'PENDIENTE';
        nextPaidAt = null;
      }
    }

    const updated = await prisma.projectCommission.update({
      where: { id },
      data: {
        commissionPct: nextPct,
        baseAmount: nextBase,
        commissionAmount: nextCommissionAmount,
        paidAmount: nextPaidAmount,
        status: nextStatus,
        paidAt: nextPaidAt,
        ...(parsed.data.exchangeRate !== undefined
          ? { exchangeRate: parsed.data.exchangeRate }
          : {}),
        ...(parsed.data.personName !== undefined ? { personName: parsed.data.personName } : {}),
        ...(parsed.data.roleLabel !== undefined ? { roleLabel: parsed.data.roleLabel } : {}),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      },
      include: commissionInclude,
    });

    const displayName = existing.user?.nombre || updated.personName || 'Externo';
    await logAudit(req, {
      action: 'UPDATE',
      entityType: 'PROJECT_COMMISSION',
      entityId: updated.id,
      entityLabel: `${existing.project.code} · ${displayName}`,
      projectId: existing.projectId,
      summary: `${req.user.nombre} actualizó comisión de ${displayName} en ${existing.project.code} (${updated.status})`,
      changes: diffFields(existing, updated, [
        'personName',
        'roleLabel',
        'commissionPct',
        'baseAmount',
        'commissionAmount',
        'paidAmount',
        'exchangeRate',
        'status',
      ]),
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── DELETE /api/commissions/:id ────────────────────────
export async function deleteCommission(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.projectCommission.findUnique({
      where: { id },
      include: {
        user: { select: { nombre: true } },
        project: { select: { code: true } },
      },
    });
    if (!existing) return res.status(404).json({ error: 'Comisión no encontrada.' });

    await prisma.projectCommission.delete({ where: { id } });

    const displayName = existing.user?.nombre || existing.personName || 'Externo';
    await logAudit(req, {
      action: 'DELETE',
      entityType: 'PROJECT_COMMISSION',
      entityId: id,
      entityLabel: `${existing.project.code} · ${displayName}`,
      projectId: existing.projectId,
      summary: `${req.user.nombre} eliminó comisión de ${displayName} en ${existing.project.code}`,
    });

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/commissions/sync ─────────────────────────
export async function syncAllCommissions(req, res) {
  try {
    const projects = await prisma.project.findMany({
      where: { deletedAt: null },
      select: { id: true },
    });

    let totalCreated = 0;
    let totalUpdated = 0;
    for (const p of projects) {
      const result = await syncDefaultProjectCommissions(p.id, { recalculatePending: true });
      totalCreated += result.created;
      totalUpdated += result.updated;
    }

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'PROJECT_COMMISSION',
      summary: `${req.user.nombre} sincronizó comisiones en ${projects.length} proyectos (+${totalCreated} creadas, ${totalUpdated} actualizadas)`,
    });

    res.json({
      projectsProcessed: projects.length,
      created: totalCreated,
      updated: totalUpdated,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

const selectCommissionOptionSchema = z.object({
  selectedOptionGroup: z.string().trim().max(80).nullable(),
});

// ── PATCH /api/projects/:id/commissions/option ─────────
export async function updateProjectCommissionOption(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID de proyecto inválido.' });

    const parsed = selectCommissionOptionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const project = await prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
      include: { quote: { include: { items: true } } },
    });
    if (!project) return res.status(404).json({ error: 'Proyecto no encontrado.' });
    if (!project.quote) {
      return res.status(400).json({ error: 'Este proyecto no tiene un presupuesto asociado.' });
    }

    const nextOption = parsed.data.selectedOptionGroup?.trim() || null;
    if (nextOption) {
      const available = getQuoteOptionGroups(project.quote.items || []);
      if (!available.includes(nextOption)) {
        return res
          .status(400)
          .json({ error: 'La opción seleccionada no existe en el presupuesto.' });
      }
    }

    await prisma.quote.update({
      where: { id: project.quote.id },
      data: { selectedOptionGroup: nextOption },
    });

    const syncResult = await syncDefaultProjectCommissions(projectId, { recalculatePending: true });

    await logAudit(req, {
      action: 'UPDATE',
      entityType: 'PROJECT_COMMISSION',
      entityId: projectId,
      entityLabel: project.code,
      summary: `${req.user.nombre} seleccionó la opción "${nextOption || 'Todas'}" del presupuesto ${project.quote.numero} para comisiones`,
    });

    res.json({
      selectedOptionGroup: nextOption,
      ...syncResult,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
