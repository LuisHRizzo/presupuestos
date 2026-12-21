import prisma from '../lib/prisma.js';
import { canViewRealCosts, round2 } from '../lib/pricing.js';
import {
  CURRENCIES,
  OPEN_STAGES,
  OPPORTUNITY_STAGES,
  canAccessOpportunity,
  opportunityListInclude,
} from '../lib/opportunityHelpers.js';

export {
  createOpportunity,
  deleteOpportunity,
  updateOpportunity,
  updateOpportunityStage,
} from './opportunityMutationController.js';
export {
  createOpportunityActivity,
  deleteActivity,
  updateActivity,
  upsertPreventa,
} from './opportunityActivityController.js';

// ── GET /api/opportunities/owners ──────────────────────
export async function listPipelineUsers(req, res) {
  try {
    const users = await prisma.user.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, email: true, role: true, commissionPct: true },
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
