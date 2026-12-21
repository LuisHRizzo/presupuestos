import prisma from '../lib/prisma.js';
import { canViewRealCosts, round2 } from '../lib/pricing.js';
import { diffFields, logAudit } from '../lib/audit.js';
import {
  STAGE_DEFAULT_PROBABILITY,
  STAGE_LABELS,
  canAccessOpportunity,
  createOpportunitySchema,
  opportunityListInclude,
  updateOpportunitySchema,
  updateStageSchema,
} from '../lib/opportunityHelpers.js';

// ── POST /api/opportunities ────────────────────────────
export async function createOpportunity(req, res) {
  try {
    const parsed = createOpportunitySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = parsed.data;
    const client = await prisma.client.findUnique({ where: { id: data.clientId } });
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado.' });
    if (!canViewRealCosts(req.user.role) && client.ownerId !== req.user.id) {
      return res.status(403).json({ error: 'No tenés permisos para usar este cliente.' });
    }

    if (data.contactId) {
      const contact = await prisma.contact.findFirst({
        where: { id: data.contactId, clientId: data.clientId },
      });
      if (!contact) {
        return res.status(400).json({ error: 'El contacto no pertenece al cliente seleccionado.' });
      }
    }

    const ownerId = canViewRealCosts(req.user.role) && data.ownerId ? data.ownerId : req.user.id;
    const probability =
      data.probability !== undefined
        ? data.probability
        : (STAGE_DEFAULT_PROBABILITY[data.stage] ?? 10);

    const created = await prisma.opportunity.create({
      data: {
        title: data.title,
        clientId: data.clientId,
        contactId: data.contactId ?? null,
        ownerId,
        stage: data.stage,
        probability,
        estimatedAmount: round2(data.estimatedAmount),
        currency: data.currency,
        source: data.source || null,
        expectedCloseDate: data.expectedCloseDate ?? null,
        nextFollowUpAt: data.nextFollowUpAt ?? null,
        notes: data.notes || null,
        wonAt: data.stage === 'GANADA' ? new Date() : null,
        hasPurchaseOrder: Boolean(data.hasPurchaseOrder),
        purchaseOrderNumber: data.purchaseOrderNumber || null,
        purchaseOrderDate: data.purchaseOrderDate ?? null,
      },
      include: opportunityListInclude,
    });

    res.status(201).json(created);
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'OPPORTUNITY',
      entityId: created.id,
      entityLabel: created.title,
      opportunityId: created.id,
      summary: `${req.user.nombre} creó la oportunidad "${created.title}" (${STAGE_LABELS[created.stage]})`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PATCH /api/opportunities/:id ───────────────────────
export async function updateOpportunity(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.opportunity.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Oportunidad no encontrada.' });
    if (!canAccessOpportunity(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para editar esta oportunidad.' });
    }

    const parsed = updateOpportunitySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = parsed.data;
    const targetClientId = data.clientId ?? existing.clientId;

    if (data.clientId && data.clientId !== existing.clientId) {
      const client = await prisma.client.findUnique({ where: { id: data.clientId } });
      if (!client) return res.status(404).json({ error: 'Cliente no encontrado.' });
      if (!canViewRealCosts(req.user.role) && client.ownerId !== req.user.id) {
        return res.status(403).json({ error: 'No tenés permisos para asignar este cliente.' });
      }
    }

    if (data.contactId) {
      const contact = await prisma.contact.findFirst({
        where: { id: data.contactId, clientId: targetClientId },
      });
      if (!contact) {
        return res.status(400).json({ error: 'El contacto no pertenece al cliente.' });
      }
    }

    const updatePayload = {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.clientId !== undefined ? { clientId: data.clientId } : {}),
      ...(data.contactId !== undefined ? { contactId: data.contactId } : {}),
      ...(canViewRealCosts(req.user.role) && data.ownerId !== undefined
        ? { ownerId: data.ownerId }
        : {}),
      ...(data.stage !== undefined ? { stage: data.stage } : {}),
      ...(data.probability !== undefined ? { probability: data.probability } : {}),
      ...(data.estimatedAmount !== undefined
        ? { estimatedAmount: round2(data.estimatedAmount) }
        : {}),
      ...(data.currency !== undefined ? { currency: data.currency } : {}),
      ...(data.source !== undefined ? { source: data.source || null } : {}),
      ...(data.expectedCloseDate !== undefined
        ? { expectedCloseDate: data.expectedCloseDate }
        : {}),
      ...(data.nextFollowUpAt !== undefined ? { nextFollowUpAt: data.nextFollowUpAt } : {}),
      ...(data.notes !== undefined ? { notes: data.notes || null } : {}),
      ...(data.lostReason !== undefined ? { lostReason: data.lostReason || null } : {}),
      ...(data.wonAt !== undefined ? { wonAt: data.wonAt } : {}),
      ...(data.hasPurchaseOrder !== undefined ? { hasPurchaseOrder: data.hasPurchaseOrder } : {}),
      ...(data.purchaseOrderNumber !== undefined
        ? { purchaseOrderNumber: data.purchaseOrderNumber || null }
        : {}),
      ...(data.purchaseOrderDate !== undefined
        ? { purchaseOrderDate: data.purchaseOrderDate }
        : {}),
    };

    if (data.stage && data.stage !== existing.stage) {
      if (data.probability === undefined) {
        updatePayload.probability = STAGE_DEFAULT_PROBABILITY[data.stage];
      }
      if (data.stage === 'GANADA' && !existing.wonAt && data.wonAt === undefined) {
        updatePayload.wonAt = new Date();
      }
    }

    const updated = await prisma.opportunity.update({
      where: { id },
      data: updatePayload,
      include: opportunityListInclude,
    });

    await logAudit(req, {
      action: 'UPDATE',
      entityType: 'OPPORTUNITY',
      entityId: updated.id,
      entityLabel: updated.title,
      opportunityId: updated.id,
      summary: `${req.user.nombre} actualizó la oportunidad "${updated.title}"`,
      changes: diffFields(existing, updated, [
        'title',
        'stage',
        'probability',
        'estimatedAmount',
        'currency',
        'ownerId',
        'hasPurchaseOrder',
        'purchaseOrderNumber',
      ]),
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PATCH /api/opportunities/:id/stage ─────────────────
export async function updateOpportunityStage(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.opportunity.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Oportunidad no encontrada.' });
    if (!canAccessOpportunity(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para modificar esta oportunidad.' });
    }

    const parsed = updateStageSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const {
      stage,
      probability,
      lostReason,
      hasPurchaseOrder,
      purchaseOrderNumber,
      purchaseOrderDate,
    } = parsed.data;

    const nextProbability =
      probability !== undefined ? probability : STAGE_DEFAULT_PROBABILITY[stage];

    const updated = await prisma.$transaction(async (tx) => {
      const opp = await tx.opportunity.update({
        where: { id },
        data: {
          stage,
          probability: nextProbability,
          ...(stage === 'GANADA' ? { wonAt: existing.wonAt || new Date() } : {}),
          ...(stage === 'PERDIDA' && lostReason !== undefined
            ? { lostReason: lostReason || null }
            : {}),
          ...(hasPurchaseOrder !== undefined ? { hasPurchaseOrder } : {}),
          ...(purchaseOrderNumber !== undefined
            ? { purchaseOrderNumber: purchaseOrderNumber || null }
            : {}),
          ...(purchaseOrderDate !== undefined ? { purchaseOrderDate } : {}),
        },
        include: opportunityListInclude,
      });

      if (existing.stage !== stage) {
        const extraDetail =
          stage === 'PERDIDA' && lostReason
            ? ` (Motivo: ${lostReason})`
            : stage === 'GANADA' && purchaseOrderNumber
              ? ` (OC: ${purchaseOrderNumber})`
              : '';
        await tx.activity.create({
          data: {
            type: 'NOTA',
            summary: `Etapa cambiada de "${STAGE_LABELS[existing.stage]}" a "${STAGE_LABELS[stage]}"${extraDetail}.`,
            completed: true,
            completedAt: new Date(),
            opportunityId: id,
            clientId: existing.clientId,
            userId: req.user.id,
          },
        });
      }

      return opp;
    });

    await logAudit(req, {
      action: stage === 'GANADA' ? 'APPROVE' : 'STATUS_CHANGE',
      entityType: 'OPPORTUNITY',
      entityId: updated.id,
      entityLabel: updated.title,
      opportunityId: updated.id,
      summary: `${req.user.nombre} movió "${updated.title}" de ${STAGE_LABELS[existing.stage]} a ${STAGE_LABELS[stage]}`,
      changes: diffFields(existing, updated, [
        'stage',
        'probability',
        'hasPurchaseOrder',
        'purchaseOrderNumber',
        'lostReason',
      ]),
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── DELETE /api/opportunities/:id ──────────────────────
export async function deleteOpportunity(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.opportunity.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Oportunidad no encontrada.' });
    if (!canAccessOpportunity(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para eliminar esta oportunidad.' });
    }

    await prisma.opportunity.delete({ where: { id } });
    await logAudit(req, {
      action: 'DELETE',
      entityType: 'OPPORTUNITY',
      entityId: id,
      entityLabel: existing.title,
      opportunityId: id,
      summary: `${req.user.nombre} eliminó la oportunidad "${existing.title}"`,
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
