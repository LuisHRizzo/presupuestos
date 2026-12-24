import prisma from '../lib/prisma.js';
import { canViewRealCosts, getEffectiveQuoteItems, round2 } from '../lib/pricing.js';
import { logAudit } from '../lib/audit.js';
import { cloneSchema, managerApproveSchema, statusSchema } from '../validators/quoteSchemas.js';
import {
  canAccessQuote,
  computeQuoteLinesAndTotals,
  generateNextQuoteNumber,
  sanitizeQuoteForRole,
} from '../lib/quoteHelpers.js';

export async function updateQuoteStatus(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.quote.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    if (!canAccessQuote(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para cambiar este estado.' });
    }

    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Estado inválido.' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const quote = await tx.quote.update({
        where: { id },
        data: {
          status: parsed.data.status,
          ...(parsed.data.selectedOptionGroup !== undefined
            ? { selectedOptionGroup: parsed.data.selectedOptionGroup?.trim() || null }
            : {}),
        },
        include: {
          client: true,
          opportunity: { select: { id: true, title: true, stage: true } },
          user: { select: { id: true, nombre: true, email: true, role: true } },
          items: { orderBy: { id: 'asc' } },
        },
      });

      if (existing.opportunityId) {
        const opp = await tx.opportunity.findUnique({ where: { id: existing.opportunityId } });
        if (opp) {
          if (
            parsed.data.status === 'SENT' &&
            (opp.stage === 'LEAD' || opp.stage === 'RELEVAMIENTO')
          ) {
            await tx.opportunity.update({
              where: { id: opp.id },
              data: {
                stage: 'COTIZACION',
                probability: 50,
                ...(opp.estimatedAmount === 0
                  ? { estimatedAmount: quote.total, currency: quote.currency }
                  : {}),
              },
            });
          } else if (parsed.data.status === 'APPROVED') {
            const effectiveItems = getEffectiveQuoteItems(quote);
            const effectiveTotal =
              quote.selectedOptionGroup && !quote.combineOptionTotals
                ? round2(effectiveItems.reduce((acc, it) => acc + (Number(it.totalLinea) || 0), 0))
                : quote.total;
            await tx.opportunity.update({
              where: { id: opp.id },
              data: {
                stage: 'GANADA',
                probability: 100,
                wonAt: opp.wonAt || new Date(),
                estimatedAmount: effectiveTotal,
                currency: quote.currency,
              },
            });
          }
        }
      }

      return quote;
    });

    await logAudit(req, {
      action: parsed.data.status === 'APPROVED' ? 'APPROVE' : 'STATUS_CHANGE',
      entityType: 'QUOTE',
      entityId: updated.id,
      entityLabel: updated.numero,
      opportunityId: updated.opportunityId ?? null,
      summary: `${req.user.nombre} cambió el presupuesto ${updated.numero} de ${existing.status} a ${updated.status}`,
      changes: { status: { before: existing.status, after: updated.status } },
    });

    res.json(sanitizeQuoteForRole(updated, req.user.role));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function cloneQuote(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const parsed = cloneSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: 'Parámetros inválidos.' });

    const original = await prisma.quote.findUnique({
      where: { id },
      include: { items: { orderBy: { id: 'asc' } } },
    });
    if (!original) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    if (!canAccessQuote(original, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para clonar este presupuesto.' });
    }

    const config = await prisma.systemConfig.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });

    let referenceMarkupPct = original.referenceMarkupPct;
    let resolvedItems = original.items;

    if (parsed.data.refreshPrices) {
      referenceMarkupPct = config.referenceMarkupPct;
      const productIds = original.items.filter((i) => i.productId).map((i) => i.productId);
      const serviceIds = original.items.filter((i) => i.serviceId).map((i) => i.serviceId);

      const [products, services] = await Promise.all([
        productIds.length ? prisma.product.findMany({ where: { id: { in: productIds } } }) : [],
        serviceIds.length ? prisma.serviceItem.findMany({ where: { id: { in: serviceIds } } }) : [],
      ]);
      const pMap = new Map(products.map((p) => [p.id, p]));
      const sMap = new Map(services.map((s) => [s.id, s]));

      resolvedItems = original.items.map((i) => {
        if (i.itemType === 'PRODUCT' && i.productId && pMap.has(i.productId)) {
          const p = pMap.get(i.productId);
          return { ...i, costoBaseUsd: p.costoBaseUsd, ivaPct: p.iva };
        }
        if (i.itemType === 'SERVICE' && i.serviceId && sMap.has(i.serviceId)) {
          const s = sMap.get(i.serviceId);
          return {
            ...i,
            costoBaseUsd: s.costoBaseUsd > 0 ? s.costoBaseUsd : i.costoBaseUsd,
            ivaPct: s.iva,
          };
        }
        return i;
      });
    }

    const computed = computeQuoteLinesAndTotals({
      resolvedItems,
      referenceMarkupPct,
      sellerMarkupPct: original.sellerMarkupPct,
      currency: original.currency,
      exchangeRate: original.exchangeRate,
    });

    const validUntil = new Date();
    validUntil.setDate(validUntil.getDate() + (config.quoteValidityDays || 30));

    const cloned = await prisma.$transaction(async (tx) => {
      const numero = await generateNextQuoteNumber(tx);
      return tx.quote.create({
        data: {
          numero,
          version: original.version + 1,
          parentQuoteId: original.id,
          status: 'DRAFT',
          documentType: original.documentType,
          modalidad: original.modalidad,
          currency: original.currency,
          exchangeRate: original.exchangeRate,
          referenceMarkupPct,
          sellerMarkupPct: original.sellerMarkupPct,
          projectName: original.projectName,
          projectDescription: original.projectDescription,
          objectives: original.objectives,
          scope: original.scope,
          outOfScope: original.outOfScope,
          solution: original.solution,
          paymentTerms: original.paymentTerms,
          deliveryTime: original.deliveryTime,
          warrantyTerms: original.warrantyTerms,
          combineOptionTotals: Boolean(original.combineOptionTotals),
          selectedOptionGroup: null,
          proposalData: original.proposalData ?? undefined,
          offerLetter: original.offerLetter,
          notes: original.notes,
          validUntil,
          subtotal: computed.subtotal,
          totalIva: computed.totalIva,
          total: computed.total,
          clientId: original.clientId,
          opportunityId: original.opportunityId,
          userId: req.user.id,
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

    res.status(201).json(sanitizeQuoteForRole(cloned, req.user.role));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function deleteQuote(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.quote.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    if (!canAccessQuote(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para eliminar este presupuesto.' });
    }
    if (!canViewRealCosts(req.user.role) && existing.status !== 'DRAFT') {
      return res.status(400).json({ error: 'Solo podés eliminar presupuestos en borrador.' });
    }

    await prisma.quote.delete({ where: { id } });
    await logAudit(req, {
      action: 'DELETE',
      entityType: 'QUOTE',
      entityId: id,
      entityLabel: existing.numero,
      opportunityId: existing.opportunityId ?? null,
      summary: `${req.user.nombre} eliminó el presupuesto ${existing.numero}`,
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/quotes/:id/manager-approve ───────────────
export async function toggleManagerApproval(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.quote.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Presupuesto no encontrado.' });

    const parsed = managerApproveSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const { approved, notes } = parsed.data;
    const updated = await prisma.quote.update({
      where: { id },
      data: {
        managerApproved: approved,
        managerApprovedAt: approved ? new Date() : null,
        managerApprovedById: approved ? req.user.id : null,
        managerApprovalNotes: notes ?? null,
      },
      include: {
        client: true,
        opportunity: { select: { id: true, title: true, stage: true } },
        user: { select: { id: true, nombre: true, email: true, role: true } },
        managerApprovedBy: { select: { id: true, nombre: true } },
        items: { orderBy: { id: 'asc' } },
      },
    });

    await logAudit(req, {
      action: approved ? 'APPROVE' : 'UPDATE',
      entityType: 'QUOTE',
      entityId: updated.id,
      entityLabel: updated.numero,
      opportunityId: updated.opportunityId ?? null,
      summary: `${req.user.nombre} ${approved ? 'autorizó internamente' : 'revocó la autorización interna de'} el presupuesto ${updated.numero}`,
      changes: {
        managerApproved: { before: existing.managerApproved, after: approved },
      },
    });

    res.json(sanitizeQuoteForRole(updated, req.user.role));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
