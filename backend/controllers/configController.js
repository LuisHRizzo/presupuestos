import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { canViewRealCosts } from '../lib/pricing.js';
import { DEFAULT_OFFER_LETTER_PROMPT, isLlmConfigured } from '../services/offerLetterService.js';
import { diffFields, logAudit } from '../lib/audit.js';

const updateConfigSchema = z.object({
  referenceMarkupPct: z.coerce.number().min(0).max(300).optional(),
  defaultUsdRate: z.coerce.number().positive('La cotización USD debe ser mayor a 0').optional(),
  companyName: z.string().trim().min(2).max(120).optional(),
  companyTagline: z.string().trim().min(2).max(200).optional(),
  companyCuit: z.string().trim().min(2).max(40).optional(),
  companyAddress: z.string().trim().min(2).max(200).optional(),
  quoteValidityDays: z.coerce.number().int().min(1).max(365).optional(),
  priceStaleDays: z.coerce.number().int().min(1).max(3650).optional(),
  offerLetterSystemPrompt: z.string().nullable().optional(),
});

async function ensureConfig() {
  return prisma.systemConfig.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}

// ── GET /api/config ────────────────────────────────────
export async function getConfig(req, res) {
  try {
    const config = await ensureConfig();
    const aiAvailable = isLlmConfigured();

    if (req.user.role === 'ADMIN') {
      return res.json({
        ...config,
        defaultOfferLetterPrompt: DEFAULT_OFFER_LETTER_PROMPT,
        aiAvailable,
      });
    }

    if (canViewRealCosts(req.user.role)) {
      const { offerLetterSystemPrompt: _adminOnly, ...pmConfig } = config;
      return res.json({ ...pmConfig, aiAvailable });
    }

    // INSTALADOR no ve referenceMarkupPct ni offerLetterSystemPrompt
    const {
      referenceMarkupPct: _hiddenRef,
      offerLetterSystemPrompt: _adminOnly,
      ...publicConfig
    } = config;
    res.json({ ...publicConfig, aiAvailable });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PUT /api/config ────────────────────────────────────
export async function updateConfig(req, res) {
  try {
    const parsed = updateConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = { ...parsed.data };
    if (req.user.role !== 'ADMIN') {
      delete data.offerLetterSystemPrompt;
    }

    const prev = await ensureConfig();
    const updated = await prisma.systemConfig.update({
      where: { id: 1 },
      data,
    });

    await logAudit(req, {
      action: 'UPDATE',
      entityType: 'CONFIG',
      entityId: 1,
      entityLabel: updated.companyName,
      summary: `${req.user.nombre} actualizó la configuración global del sistema`,
      changes: diffFields(prev, updated, [
        'referenceMarkupPct',
        'defaultUsdRate',
        'companyName',
        'quoteValidityDays',
        'priceStaleDays',
      ]),
    });

    res.json({
      ...updated,
      ...(req.user.role === 'ADMIN' ? { defaultOfferLetterPrompt: DEFAULT_OFFER_LETTER_PROMPT } : {}),
      aiAvailable: isLlmConfigured(),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
