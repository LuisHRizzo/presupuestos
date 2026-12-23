import prisma from '../lib/prisma.js';
import { buildDefaultProposalData } from '../services/proposalTemplateService.js';
import { generateBudgetContent } from '../services/budgetAiService.js';
import { generateOfferLetter } from '../services/offerLetterService.js';
import {
  generateBudgetContentSchema,
  generateOfferLetterSchema,
} from '../validators/quoteSchemas.js';
import { canAccessQuote, sanitizePublicQuote, sanitizeQuoteForRole } from '../lib/quoteHelpers.js';

export async function generateQuoteProposalTemplate(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const [quote, config] = await Promise.all([
      prisma.quote.findUnique({
        where: { id },
        include: {
          client: true,
          user: { select: { id: true, nombre: true, email: true, role: true } },
          items: { orderBy: { id: 'asc' } },
        },
      }),
      prisma.systemConfig.findUnique({ where: { id: 1 } }),
    ]);

    if (!quote) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    if (!canAccessQuote(quote, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos sobre este presupuesto.' });
    }

    const proposalData = buildDefaultProposalData(quote, config || {});

    const updated = await prisma.quote.update({
      where: { id },
      data: { proposalData },
      include: {
        client: true,
        user: { select: { id: true, nombre: true, email: true, role: true } },
        items: { orderBy: { id: 'asc' } },
      },
    });

    res.json({
      proposalData,
      quote: sanitizeQuoteForRole(updated, req.user.role),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function generateOfferLetterHandler(req, res) {
  try {
    const parsed = generateOfferLetterSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const config = await prisma.systemConfig.findUnique({ where: { id: 1 } });
    const offerLetter = await generateOfferLetter(parsed.data, config || {});

    if (parsed.data.quoteId) {
      const existing = await prisma.quote.findUnique({ where: { id: parsed.data.quoteId } });
      if (existing && canAccessQuote(existing, req.user)) {
        await prisma.quote.update({
          where: { id: existing.id },
          data: { offerLetter },
        });
      }
    }

    res.json({ offerLetter });
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: error.message });
  }
}

export async function generateBudgetContentHandler(req, res) {
  try {
    const parsed = generateBudgetContentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const config = await prisma.systemConfig.findUnique({ where: { id: 1 } });
    const content = await generateBudgetContent(parsed.data, config || {});
    res.json(content);
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: error.message });
  }
}

// ── GET /api/public/quotes/:shareToken (sin auth) ──────
export async function getPublicQuote(req, res) {
  try {
    const shareToken = String(req.params.shareToken || '').trim();
    if (!shareToken) return res.status(400).json({ error: 'Token requerido.' });

    const [quote, config] = await Promise.all([
      prisma.quote.findUnique({
        where: { shareToken },
        include: {
          client: true,
          user: { select: { nombre: true, email: true } },
          items: { orderBy: { id: 'asc' } },
        },
      }),
      prisma.systemConfig.findUnique({ where: { id: 1 } }),
    ]);

    if (!quote) return res.status(404).json({ error: 'Propuesta no encontrada.' });

    res.json(sanitizePublicQuote(quote, config || {}));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
