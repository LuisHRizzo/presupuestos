import prisma from '../lib/prisma.js';
import { canViewRealCosts } from '../lib/pricing.js';
import { syncDefaultProjectCommissions } from '../lib/commissionHelpers.js';
import { logAudit } from '../lib/audit.js';
import { pushQuoteToDolibarr, runAutoSyncToDolibarr } from '../services/dolibarrService.js';
import {
  CURRENCIES,
  QUOTE_STATUSES,
  SALE_MODES,
  createQuoteSchema,
  updateQuoteSchema,
} from '../validators/quoteSchemas.js';
import {
  canAccessQuote,
  computeQuoteLinesAndTotals,
  generateNextQuoteNumber,
  resolveInputItems,
  sanitizePublicQuote,
  sanitizeQuoteForRole,
} from '../lib/quoteHelpers.js';

export { computeQuoteLinesAndTotals, sanitizePublicQuote, sanitizeQuoteForRole };
export {
  cloneQuote,
  deleteQuote,
  toggleManagerApproval,
  updateQuoteStatus,
} from './quoteLifecycleController.js';
export {
  generateBudgetContentHandler,
  generateOfferLetterHandler,
  generateQuoteProposalTemplate,
  getPublicQuote,
} from './quoteProposalController.js';

export async function listQuotes(req, res) {
  try {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();
    const modalidad = String(req.query.modalidad || '').trim();
    const currency = String(req.query.currency || '').trim();
    const clientId = req.query.clientId ? parseInt(req.query.clientId, 10) : null;
    const filterUserId =
      req.query.userId && canViewRealCosts(req.user.role) ? parseInt(req.query.userId, 10) : null;

    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 20, 1), 100);

    const baseScope = canViewRealCosts(req.user.role)
      ? filterUserId
        ? { userId: filterUserId }
        : {}
      : { userId: req.user.id };

    const where = {
      ...baseScope,
      ...(QUOTE_STATUSES.includes(status) ? { status } : {}),
      ...(SALE_MODES.includes(modalidad) ? { modalidad } : {}),
      ...(CURRENCIES.includes(currency) ? { currency } : {}),
      ...(clientId && !Number.isNaN(clientId) ? { clientId } : {}),
      ...(q
        ? {
            OR: [
              { numero: { contains: q, mode: 'insensitive' } },
              { projectName: { contains: q, mode: 'insensitive' } },
              { client: { nombre: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, quotes, groupedCounts] = await Promise.all([
      prisma.quote.count({ where }),
      prisma.quote.findMany({
        where,
        include: {
          client: { select: { id: true, nombre: true, cuit: true, email: true } },
          opportunity: { select: { id: true, title: true, stage: true } },
          user: { select: { id: true, nombre: true, email: true, role: true } },
          _count: { select: { items: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.quote.groupBy({
        by: ['status'],
        where: baseScope,
        _count: { status: true },
      }),
    ]);

    const summary = { DRAFT: 0, SENT: 0, APPROVED: 0, REJECTED: 0, EXPIRED: 0 };
    groupedCounts.forEach((g) => {
      summary[g.status] = g._count.status;
    });

    res.json({
      items: quotes.map((qt) => sanitizeQuoteForRole(qt, req.user.role)),
      total,
      page,
      pageSize,
      totalPages: Math.max(Math.ceil(total / pageSize), 1),
      summary,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function getQuote(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const quote = await prisma.quote.findUnique({
      where: { id },
      include: {
        client: true,
        opportunity: { select: { id: true, title: true, stage: true } },
        user: { select: { id: true, nombre: true, email: true, role: true } },
        managerApprovedBy: { select: { id: true, nombre: true } },
        items: { orderBy: { id: 'asc' } },
      },
    });

    if (!quote) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    if (!canAccessQuote(quote, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para ver este presupuesto.' });
    }

    res.json(sanitizeQuoteForRole(quote, req.user.role));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function createQuote(req, res) {
  try {
    const parsed = createQuoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = parsed.data;
    const config = await prisma.systemConfig.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });

    if (data.clientId) {
      const client = await prisma.client.findUnique({ where: { id: data.clientId } });
      if (!client) return res.status(404).json({ error: 'Cliente no encontrado.' });
      if (!canViewRealCosts(req.user.role) && client.ownerId !== req.user.id) {
        return res.status(403).json({ error: 'No tenés permisos para usar este cliente.' });
      }
    }

    if (data.opportunityId) {
      const opp = await prisma.opportunity.findUnique({ where: { id: data.opportunityId } });
      if (!opp) return res.status(404).json({ error: 'Oportunidad no encontrada.' });
      if (!canViewRealCosts(req.user.role) && opp.ownerId !== req.user.id) {
        return res.status(403).json({ error: 'No tenés permisos para vincular esta oportunidad.' });
      }
    }

    let ownerUserId = req.user.id;
    if (canViewRealCosts(req.user.role) && data.userId) {
      const targetUser = await prisma.user.findUnique({
        where: { id: data.userId },
        select: { id: true },
      });
      if (!targetUser) return res.status(404).json({ error: 'Usuario responsable no encontrado.' });
      ownerUserId = targetUser.id;
    }

    const referenceMarkupPct =
      canViewRealCosts(req.user.role) && data.referenceMarkupPct !== undefined
        ? data.referenceMarkupPct
        : config.referenceMarkupPct;
    const exchangeRate = data.currency === 'ARS' ? (data.exchangeRate ?? config.defaultUsdRate) : 1;

    const resolvedItems = await resolveInputItems(data.items, req.user.role, referenceMarkupPct);
    const computed = computeQuoteLinesAndTotals({
      resolvedItems,
      referenceMarkupPct,
      sellerMarkupPct: data.sellerMarkupPct,
      currency: data.currency,
      exchangeRate,
    });

    const defaultValidUntil = new Date();
    defaultValidUntil.setDate(defaultValidUntil.getDate() + (config.quoteValidityDays || 30));

    const created = await prisma.$transaction(async (tx) => {
      const numero = await generateNextQuoteNumber(tx);
      return tx.quote.create({
        data: {
          numero,
          version: 1,
          status: 'DRAFT',
          documentType: data.documentType,
          modalidad: data.modalidad,
          currency: data.currency,
          exchangeRate,
          referenceMarkupPct,
          sellerMarkupPct: data.sellerMarkupPct,
          projectName: data.projectName || null,
          projectDescription: data.projectDescription || null,
          objectives: data.objectives || null,
          scope: data.scope || null,
          outOfScope: data.outOfScope || null,
          solution: data.solution || null,
          paymentTerms: data.paymentTerms || null,
          deliveryTime: data.deliveryTime || null,
          warrantyTerms: data.warrantyTerms || null,
          combineOptionTotals: Boolean(data.combineOptionTotals),
          selectedOptionGroup: data.selectedOptionGroup?.trim() || null,
          proposalData: data.proposalData ?? undefined,
          offerLetter: data.offerLetter || null,
          notes: data.notes || null,
          validUntil: data.validUntil ? new Date(data.validUntil) : defaultValidUntil,
          subtotal: computed.subtotal,
          totalIva: computed.totalIva,
          total: computed.total,
          clientId: data.clientId || null,
          opportunityId: data.opportunityId || null,
          userId: ownerUserId,
          items: { create: computed.items },
        },
        include: {
          client: true,
          opportunity: { select: { id: true, title: true, stage: true } },
          user: { select: { id: true, nombre: true, email: true, role: true } },
          items: { orderBy: { id: 'asc' } },
        },
      });
    });

    res.status(201).json(sanitizeQuoteForRole(created, req.user.role));
    runAutoSyncToDolibarr(`quote:${created.id}`, () => pushQuoteToDolibarr(created.id));
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'QUOTE',
      entityId: created.id,
      entityLabel: created.numero,
      opportunityId: created.opportunityId ?? null,
      summary: `${req.user.nombre} creó el presupuesto ${created.numero}${created.projectName ? ` (${created.projectName})` : ''}`,
    });
  } catch (error) {
    if (error.message?.includes('Ítem #')) {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: error.message });
  }
}

export async function updateQuote(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.quote.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!existing) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    if (!canAccessQuote(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para editar este presupuesto.' });
    }

    const parsed = updateQuoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = parsed.data;
    if (canViewRealCosts(req.user.role) && data.userId !== undefined) {
      const targetUser = await prisma.user.findUnique({
        where: { id: data.userId },
        select: { id: true },
      });
      if (!targetUser) return res.status(404).json({ error: 'Usuario responsable no encontrado.' });
    }
    if (data.opportunityId) {
      const opp = await prisma.opportunity.findUnique({ where: { id: data.opportunityId } });
      if (!opp) return res.status(404).json({ error: 'Oportunidad no encontrada.' });
      if (!canViewRealCosts(req.user.role) && opp.ownerId !== req.user.id) {
        return res.status(403).json({ error: 'No tenés permisos para vincular esta oportunidad.' });
      }
    }
    const currency = data.currency ?? existing.currency;
    const sellerMarkupPct = data.sellerMarkupPct ?? existing.sellerMarkupPct;

    const referenceMarkupPct =
      canViewRealCosts(req.user.role) && data.referenceMarkupPct !== undefined
        ? data.referenceMarkupPct
        : existing.referenceMarkupPct;
    const exchangeRate =
      currency === 'ARS'
        ? (data.exchangeRate ?? (existing.exchangeRate > 1 ? existing.exchangeRate : 1200))
        : 1;

    let computed = null;
    if (data.items) {
      const resolvedItems = await resolveInputItems(data.items, req.user.role, referenceMarkupPct);
      computed = computeQuoteLinesAndTotals({
        resolvedItems,
        referenceMarkupPct,
        sellerMarkupPct,
        currency,
        exchangeRate,
      });
    } else if (
      data.currency !== undefined ||
      data.exchangeRate !== undefined ||
      data.sellerMarkupPct !== undefined ||
      (canViewRealCosts(req.user.role) && data.referenceMarkupPct !== undefined)
    ) {
      computed = computeQuoteLinesAndTotals({
        resolvedItems: existing.items,
        referenceMarkupPct,
        sellerMarkupPct,
        currency,
        exchangeRate,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (computed) {
        await tx.quoteItem.deleteMany({ where: { quoteId: id } });
      }

      return tx.quote.update({
        where: { id },
        data: {
          ...(data.clientId !== undefined ? { clientId: data.clientId } : {}),
          ...(data.opportunityId !== undefined ? { opportunityId: data.opportunityId } : {}),
          ...(canViewRealCosts(req.user.role) && data.userId !== undefined
            ? { userId: data.userId }
            : {}),
          ...(data.documentType !== undefined ? { documentType: data.documentType } : {}),
          ...(data.modalidad !== undefined ? { modalidad: data.modalidad } : {}),
          currency,
          exchangeRate,
          referenceMarkupPct,
          sellerMarkupPct,
          ...(data.projectName !== undefined ? { projectName: data.projectName } : {}),
          ...(data.projectDescription !== undefined
            ? { projectDescription: data.projectDescription }
            : {}),
          ...(data.objectives !== undefined ? { objectives: data.objectives } : {}),
          ...(data.scope !== undefined ? { scope: data.scope } : {}),
          ...(data.outOfScope !== undefined ? { outOfScope: data.outOfScope } : {}),
          ...(data.solution !== undefined ? { solution: data.solution } : {}),
          ...(data.paymentTerms !== undefined ? { paymentTerms: data.paymentTerms } : {}),
          ...(data.deliveryTime !== undefined ? { deliveryTime: data.deliveryTime } : {}),
          ...(data.warrantyTerms !== undefined ? { warrantyTerms: data.warrantyTerms } : {}),
          ...(data.combineOptionTotals !== undefined
            ? { combineOptionTotals: Boolean(data.combineOptionTotals) }
            : {}),
          ...(data.selectedOptionGroup !== undefined
            ? { selectedOptionGroup: data.selectedOptionGroup?.trim() || null }
            : {}),
          ...(data.proposalData !== undefined ? { proposalData: data.proposalData } : {}),
          ...(data.offerLetter !== undefined ? { offerLetter: data.offerLetter } : {}),
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
          ...(data.validUntil !== undefined
            ? { validUntil: data.validUntil ? new Date(data.validUntil) : null }
            : {}),
          ...(computed
            ? {
                subtotal: computed.subtotal,
                totalIva: computed.totalIva,
                total: computed.total,
                items: { create: computed.items },
              }
            : {}),
        },
        include: {
          client: true,
          opportunity: { select: { id: true, title: true, stage: true } },
          user: { select: { id: true, nombre: true, email: true, role: true } },
          items: { orderBy: { id: 'asc' } },
        },
      });
    });

    if (
      updated.selectedOptionGroup !== existing.selectedOptionGroup ||
      updated.combineOptionTotals !== existing.combineOptionTotals
    ) {
      const linkedProjects = await prisma.project.findMany({
        where: { quoteId: updated.id, deletedAt: null },
        select: { id: true },
      });
      for (const proj of linkedProjects) {
        await syncDefaultProjectCommissions(proj.id, { recalculatePending: true });
      }
    }

    res.json(sanitizeQuoteForRole(updated, req.user.role));
  } catch (error) {
    if (error.message?.includes('Ítem #')) {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: error.message });
  }
}
