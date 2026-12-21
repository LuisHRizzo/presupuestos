import prisma from '../lib/prisma.js';
import { canViewRealCosts } from '../lib/pricing.js';
import { logAudit } from '../lib/audit.js';
import { requireCriticalConfirmation } from '../lib/security.js';
import {
  canAccessOpportunity,
  createActivitySchema,
  preventaSchema,
  updateActivitySchema,
} from '../lib/opportunityHelpers.js';

// ── POST /api/opportunities/:id/activities ─────────────
export async function createOpportunityActivity(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.opportunity.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Oportunidad no encontrada.' });
    if (!canAccessOpportunity(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para registrar actividades aquí.' });
    }

    const parsed = createActivitySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const { type, summary, dueAt, completed, nextFollowUpAt } = parsed.data;

    const activity = await prisma.$transaction(async (tx) => {
      const created = await tx.activity.create({
        data: {
          type,
          summary,
          dueAt: dueAt ?? null,
          completed,
          completedAt: completed ? new Date() : null,
          opportunityId: id,
          clientId: existing.clientId,
          userId: req.user.id,
        },
        include: {
          user: { select: { id: true, nombre: true } },
        },
      });

      const followUpDate =
        nextFollowUpAt !== undefined ? nextFollowUpAt : !completed ? dueAt : undefined;
      if (followUpDate !== undefined) {
        await tx.opportunity.update({
          where: { id },
          data: { nextFollowUpAt: followUpDate },
        });
      }

      return created;
    });

    res.status(201).json(activity);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PATCH /api/activities/:id ──────────────────────────
export async function updateActivity(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.activity.findUnique({
      where: { id },
      include: { opportunity: { select: { ownerId: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Actividad no encontrada.' });

    const ownerId = existing.opportunity?.ownerId ?? existing.userId;
    if (
      !canViewRealCosts(req.user.role) &&
      ownerId !== req.user.id &&
      existing.userId !== req.user.id
    ) {
      return res.status(403).json({ error: 'No tenés permisos para editar esta actividad.' });
    }

    const parsed = updateActivitySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = parsed.data;
    const updated = await prisma.activity.update({
      where: { id },
      data: {
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.summary !== undefined ? { summary: data.summary } : {}),
        ...(data.dueAt !== undefined ? { dueAt: data.dueAt } : {}),
        ...(data.completed !== undefined
          ? {
              completed: data.completed,
              completedAt: data.completed ? new Date() : null,
            }
          : {}),
      },
      include: {
        user: { select: { id: true, nombre: true } },
      },
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── DELETE /api/activities/:id ─────────────────────────
export async function deleteActivity(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.activity.findUnique({
      where: { id },
      include: { opportunity: { select: { ownerId: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Actividad no encontrada.' });

    const ownerId = existing.opportunity?.ownerId ?? existing.userId;
    if (
      !canViewRealCosts(req.user.role) &&
      ownerId !== req.user.id &&
      existing.userId !== req.user.id
    ) {
      return res.status(403).json({ error: 'No tenés permisos para eliminar esta actividad.' });
    }

    await prisma.activity.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PUT /api/opportunities/:id/preventa ────────────────
export async function upsertPreventa(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const opp = await prisma.opportunity.findUnique({
      where: { id },
      include: { preventa: true },
    });
    if (!opp) return res.status(404).json({ error: 'Oportunidad no encontrada.' });
    if (!canAccessOpportunity(opp, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para editar esta oportunidad.' });
    }

    const parsed = preventaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const existing = opp.preventa;

    if (d.action === 'reopen') {
      const conf = await requireCriticalConfirmation(req, res);
      if (!conf) return;

      const updated = await prisma.preventaAssessment.upsert({
        where: { opportunityId: id },
        create: { opportunityId: id, status: 'DRAFT' },
        update: { status: 'DRAFT', completedAt: null, completedById: null },
        include: { completedBy: { select: { id: true, nombre: true } } },
      });

      await logAudit(req, {
        action: 'UPDATE',
        entityType: 'OPPORTUNITY',
        entityId: id,
        entityLabel: opp.title,
        opportunityId: id,
        summary: `${req.user.nombre} reabrió el relevamiento preventa de "${opp.title}" (${conf.justification})`,
      });
      return res.json(updated);
    }

    if (existing?.status === 'COMPLETED') {
      return res.status(400).json({
        error: 'El relevamiento preventa está completado y congelado. Reabrilo para editar.',
      });
    }

    const merged = {
      customerNeed:
        d.customerNeed !== undefined ? d.customerNeed : (existing?.customerNeed ?? null),
      siteScope: d.siteScope !== undefined ? d.siteScope : (existing?.siteScope ?? null),
      existingInfrastructure:
        d.existingInfrastructure !== undefined
          ? d.existingInfrastructure
          : (existing?.existingInfrastructure ?? null),
      connectivityPower:
        d.connectivityPower !== undefined
          ? d.connectivityPower
          : (existing?.connectivityPower ?? null),
      risks: d.risks !== undefined ? d.risks : (existing?.risks ?? null),
      fieldVisitRequired:
        d.fieldVisitRequired !== undefined
          ? d.fieldVisitRequired
          : (existing?.fieldVisitRequired ?? false),
      visitDate: d.visitDate !== undefined ? d.visitDate : (existing?.visitDate ?? null),
      evidenceSummary:
        d.evidenceSummary !== undefined ? d.evidenceSummary : (existing?.evidenceSummary ?? null),
    };

    if (d.action === 'complete') {
      const missing = [];
      if (!merged.customerNeed?.trim()) missing.push('Necesidad del cliente');
      if (!merged.siteScope?.trim()) missing.push('Sitios y alcance');
      if (!merged.existingInfrastructure?.trim()) missing.push('Infraestructura existente');
      if (!merged.connectivityPower?.trim()) missing.push('Conectividad y energía');
      if (!merged.risks?.trim()) missing.push('Riesgos');
      if (merged.fieldVisitRequired && !merged.visitDate) missing.push('Fecha de visita');
      if (merged.fieldVisitRequired && !merged.evidenceSummary?.trim()) {
        missing.push('Evidencias de visita');
      }
      if (missing.length > 0) {
        return res.status(400).json({
          error: `Faltan campos obligatorios para completar el relevamiento: ${missing.join(', ')}.`,
        });
      }
    }

    const isCompleting = d.action === 'complete';
    const saved = await prisma.preventaAssessment.upsert({
      where: { opportunityId: id },
      create: {
        opportunityId: id,
        ...merged,
        status: isCompleting ? 'COMPLETED' : 'DRAFT',
        ...(isCompleting ? { completedAt: new Date(), completedById: req.user.id } : {}),
      },
      update: {
        ...merged,
        ...(isCompleting
          ? { status: 'COMPLETED', completedAt: new Date(), completedById: req.user.id }
          : {}),
      },
      include: { completedBy: { select: { id: true, nombre: true } } },
    });

    if (isCompleting) {
      await logAudit(req, {
        action: 'APPROVE',
        entityType: 'OPPORTUNITY',
        entityId: id,
        entityLabel: opp.title,
        opportunityId: id,
        summary: `${req.user.nombre} completó y congeló el relevamiento preventa de "${opp.title}"`,
      });
    }

    res.json(saved);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
