import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { canViewRealCosts, round2 } from '../lib/pricing.js';
import { diffFields, logAudit } from '../lib/audit.js';
import { requireCriticalConfirmation } from '../lib/security.js';

const OPPORTUNITY_STAGES = [
  'LEAD',
  'RELEVAMIENTO',
  'COTIZACION',
  'NEGOCIACION',
  'GANADA',
  'PERDIDA',
];

const OPEN_STAGES = new Set(['LEAD', 'RELEVAMIENTO', 'COTIZACION', 'NEGOCIACION']);

const STAGE_DEFAULT_PROBABILITY = {
  LEAD: 10,
  RELEVAMIENTO: 25,
  COTIZACION: 50,
  NEGOCIACION: 75,
  GANADA: 100,
  PERDIDA: 0,
};

const STAGE_LABELS = {
  LEAD: 'Nuevo Lead',
  RELEVAMIENTO: 'Relevamiento / Visita Técnica',
  COTIZACION: 'Cotización Enviada',
  NEGOCIACION: 'Negociación',
  GANADA: 'Ganada',
  PERDIDA: 'Perdida',
};

const ACTIVITY_TYPES = [
  'LLAMADA',
  'WHATSAPP',
  'VISITA_TECNICA',
  'REUNION',
  'EMAIL',
  'NOTA',
];

const CURRENCIES = ['USD', 'ARS'];

function parseOptionalDate(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Fecha inválida');
  }
  return date;
}

const optionalDateSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val.trim() === '') return null;
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return 'INVALID_DATE';
    return d;
  })
  .refine((val) => val !== 'INVALID_DATE', { message: 'Formato de fecha inválido.' });

const createOpportunitySchema = z.object({
  title: z.string().trim().min(2, 'El título de la oportunidad es requerido'),
  clientId: z.coerce.number().int().positive('El cliente es requerido'),
  contactId: z.coerce.number().int().positive().nullable().optional(),
  ownerId: z.coerce.number().int().positive().optional(),
  stage: z.enum(OPPORTUNITY_STAGES).default('LEAD'),
  probability: z.coerce.number().int().min(0).max(100).optional(),
  estimatedAmount: z.coerce.number().min(0).default(0),
  currency: z.enum(CURRENCIES).default('USD'),
  source: z.string().trim().max(120).nullable().optional(),
  expectedCloseDate: optionalDateSchema,
  nextFollowUpAt: optionalDateSchema,
  notes: z.string().trim().nullable().optional(),
  hasPurchaseOrder: z.boolean().optional(),
  purchaseOrderNumber: z.string().trim().max(120).nullable().optional(),
  purchaseOrderDate: optionalDateSchema,
});

const updateOpportunitySchema = createOpportunitySchema.partial().extend({
  lostReason: z.string().trim().max(500).nullable().optional(),
  wonAt: optionalDateSchema,
});

const updateStageSchema = z.object({
  stage: z.enum(OPPORTUNITY_STAGES),
  probability: z.coerce.number().int().min(0).max(100).optional(),
  lostReason: z.string().trim().max(500).nullable().optional(),
  hasPurchaseOrder: z.boolean().optional(),
  purchaseOrderNumber: z.string().trim().max(120).nullable().optional(),
  purchaseOrderDate: optionalDateSchema,
});

const createActivitySchema = z.object({
  type: z.enum(ACTIVITY_TYPES).default('NOTA'),
  summary: z.string().trim().min(2, 'El resumen de la actividad es requerido'),
  dueAt: optionalDateSchema,
  completed: z.boolean().default(true),
  nextFollowUpAt: optionalDateSchema,
});

const updateActivitySchema = z.object({
  type: z.enum(ACTIVITY_TYPES).optional(),
  summary: z.string().trim().min(2).optional(),
  dueAt: optionalDateSchema,
  completed: z.boolean().optional(),
});

function canAccessOpportunity(opp, user) {
  return canViewRealCosts(user.role) || opp.ownerId === user.id;
}

const opportunityListInclude = {
  client: {
    select: {
      id: true,
      nombre: true,
      telefono: true,
      email: true,
    },
  },
  contact: {
    select: {
      id: true,
      nombre: true,
      cargo: true,
      telefono: true,
      email: true,
    },
  },
  owner: {
    select: {
      id: true,
      nombre: true,
      email: true,
    },
  },
  quotes: {
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      numero: true,
      version: true,
      status: true,
      total: true,
      currency: true,
      validUntil: true,
      createdAt: true,
    },
  },
  projects: {
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
    },
  },
  _count: {
    select: {
      quotes: true,
      activities: true,
    },
  },
};

// ── GET /api/opportunities/owners ──────────────────────
export async function listPipelineUsers(req, res) {
  try {
    const users = await prisma.user.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, email: true, role: true },
      orderBy: { nombre: 'asc' },
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── GET /api/opportunities ─────────────────────────────
export async function listOpportunities(req, res) {
  try {
    const q = String(req.query.q || '').trim();
    const stage = String(req.query.stage || '').trim();
    const currency = String(req.query.currency || '').trim();
    const clientId = req.query.clientId ? parseInt(req.query.clientId, 10) : null;
    const requestedOwnerId = req.query.ownerId ? parseInt(req.query.ownerId, 10) : null;

    const isPrivileged = canViewRealCosts(req.user.role);

    const where = {
      ...(isPrivileged ? {} : { ownerId: req.user.id }),
      ...(isPrivileged && requestedOwnerId && !Number.isNaN(requestedOwnerId)
        ? { ownerId: requestedOwnerId }
        : {}),
      ...(OPPORTUNITY_STAGES.includes(stage) ? { stage } : {}),
      ...(CURRENCIES.includes(currency) ? { currency } : {}),
      ...(clientId && !Number.isNaN(clientId) ? { clientId } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { client: { nombre: { contains: q, mode: 'insensitive' } } },
              { purchaseOrderNumber: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const items = await prisma.opportunity.findMany({
      where,
      include: opportunityListInclude,
      orderBy: [{ updatedAt: 'desc' }],
    });

    const now = new Date();
    const inSevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    let openCount = 0;
    let wonCount = 0;
    let lostCount = 0;
    let openTotalUsd = 0;
    let openTotalArs = 0;
    let weightedUsd = 0;
    let weightedArs = 0;
    let overdueFollowUps = 0;
    let expiringQuotes = 0;

    for (const opp of items) {
      if (opp.stage === 'GANADA') {
        wonCount += 1;
      } else if (opp.stage === 'PERDIDA') {
        lostCount += 1;
      } else if (OPEN_STAGES.has(opp.stage)) {
        openCount += 1;
        const amount = Number(opp.estimatedAmount || 0);
        const weight = Number(opp.probability || 0) / 100;

        if (opp.currency === 'ARS') {
          openTotalArs = round2(openTotalArs + amount);
          weightedArs = round2(weightedArs + amount * weight);
        } else {
          openTotalUsd = round2(openTotalUsd + amount);
          weightedUsd = round2(weightedUsd + amount * weight);
        }

        if (opp.nextFollowUpAt && new Date(opp.nextFollowUpAt) < now) {
          overdueFollowUps += 1;
        }

        const hasExpiringQuote = (opp.quotes || []).some(
          (qt) => qt.status === 'SENT' && qt.validUntil && new Date(qt.validUntil) <= inSevenDays,
        );
        if (hasExpiringQuote) {
          expiringQuotes += 1;
        }
      }
    }

    const closedTotal = wonCount + lostCount;
    const conversionRatePct = closedTotal > 0 ? round2((wonCount / closedTotal) * 100) : 0;

    res.json({
      items,
      metrics: {
        openCount,
        wonCount,
        lostCount,
        conversionRatePct,
        openTotalUsd,
        openTotalArs,
        weightedUsd,
        weightedArs,
        overdueFollowUps,
        expiringQuotes,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── GET /api/opportunities/:id ─────────────────────────
export async function getOpportunity(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const opportunity = await prisma.opportunity.findUnique({
      where: { id },
      include: {
        client: {
          include: {
            contacts: {
              orderBy: [{ esPrincipal: 'desc' }, { nombre: 'asc' }],
            },
          },
        },
        contact: true,
        owner: { select: { id: true, nombre: true, email: true, role: true } },
        quotes: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            numero: true,
            version: true,
            status: true,
            modalidad: true,
            currency: true,
            total: true,
            validUntil: true,
            projectName: true,
            createdAt: true,
          },
        },
        projects: {
          orderBy: { createdAt: 'desc' },
          where: { deletedAt: null },
          select: {
            id: true,
            code: true,
            name: true,
            status: true,
          },
        },
        preventa: {
          include: {
            completedBy: { select: { id: true, nombre: true } },
          },
        },
        activities: {
          orderBy: { createdAt: 'desc' },
          include: {
            user: { select: { id: true, nombre: true } },
          },
        },
      },
    });

    if (!opportunity) return res.status(404).json({ error: 'Oportunidad no encontrada.' });
    if (!canAccessOpportunity(opportunity, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para ver esta oportunidad.' });
    }

    res.json(opportunity);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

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

    const ownerId =
      canViewRealCosts(req.user.role) && data.ownerId ? data.ownerId : req.user.id;
    const probability =
      data.probability !== undefined
        ? data.probability
        : STAGE_DEFAULT_PROBABILITY[data.stage] ?? 10;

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
      ...(data.hasPurchaseOrder !== undefined
        ? { hasPurchaseOrder: data.hasPurchaseOrder }
        : {}),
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

    const { stage, probability, lostReason, hasPurchaseOrder, purchaseOrderNumber, purchaseOrderDate } =
      parsed.data;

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

      const followUpDate = nextFollowUpAt !== undefined ? nextFollowUpAt : !completed ? dueAt : undefined;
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
    if (!canViewRealCosts(req.user.role) && ownerId !== req.user.id && existing.userId !== req.user.id) {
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
    if (!canViewRealCosts(req.user.role) && ownerId !== req.user.id && existing.userId !== req.user.id) {
      return res.status(403).json({ error: 'No tenés permisos para eliminar esta actividad.' });
    }

    await prisma.activity.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

const preventaSchema = z.object({
  action: z.enum(['save', 'complete', 'reopen']).default('save'),
  customerNeed: z.string().trim().nullable().optional(),
  siteScope: z.string().trim().nullable().optional(),
  existingInfrastructure: z.string().trim().nullable().optional(),
  connectivityPower: z.string().trim().nullable().optional(),
  risks: z.string().trim().nullable().optional(),
  fieldVisitRequired: z.boolean().optional(),
  visitDate: optionalDateSchema,
  evidenceSummary: z.string().trim().nullable().optional(),
});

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
      customerNeed: d.customerNeed !== undefined ? d.customerNeed : existing?.customerNeed ?? null,
      siteScope: d.siteScope !== undefined ? d.siteScope : existing?.siteScope ?? null,
      existingInfrastructure:
        d.existingInfrastructure !== undefined
          ? d.existingInfrastructure
          : existing?.existingInfrastructure ?? null,
      connectivityPower:
        d.connectivityPower !== undefined
          ? d.connectivityPower
          : existing?.connectivityPower ?? null,
      risks: d.risks !== undefined ? d.risks : existing?.risks ?? null,
      fieldVisitRequired:
        d.fieldVisitRequired !== undefined
          ? d.fieldVisitRequired
          : existing?.fieldVisitRequired ?? false,
      visitDate: d.visitDate !== undefined ? d.visitDate : existing?.visitDate ?? null,
      evidenceSummary:
        d.evidenceSummary !== undefined ? d.evidenceSummary : existing?.evidenceSummary ?? null,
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
