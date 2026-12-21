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
  dolibarrUrl: z.string().trim().url('URL de Dolibarr inválida').nullable().optional(),
  dolibarrApiKey: z.string().trim().nullable().optional(),
});

async function ensureConfig() {
  return prisma.systemConfig.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}

function sanitizeConfigForClient(config, role) {
  const { dolibarrApiKey, ...rest } = config;
  const dolibarrConfigured = Boolean(dolibarrApiKey || process.env.DOLIBARR_API_KEY);
  const aiAvailable = isLlmConfigured();

  if (role === 'ADMIN') {
    return {
      ...rest,
      dolibarrConfigured,
      defaultOfferLetterPrompt: DEFAULT_OFFER_LETTER_PROMPT,
      aiAvailable,
    };
  }

  if (canViewRealCosts(role)) {
    const { offerLetterSystemPrompt: _adminOnly, dolibarrUrl: _adminUrl, ...pmConfig } = rest;
    return { ...pmConfig, dolibarrConfigured, aiAvailable };
  }

  const {
    referenceMarkupPct: _hiddenRef,
    offerLetterSystemPrompt: _adminOnly,
    dolibarrUrl: _adminUrl,
    ...publicConfig
  } = rest;
  return { ...publicConfig, dolibarrConfigured, aiAvailable };
}

// ── GET /api/config ────────────────────────────────────
export async function getConfig(req, res) {
  try {
    const config = await ensureConfig();
    res.json(sanitizeConfigForClient(config, req.user.role));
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
      delete data.dolibarrUrl;
      delete data.dolibarrApiKey;
    } else {
      if (data.dolibarrApiKey === '') {
        delete data.dolibarrApiKey;
      }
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

    res.json(sanitizeConfigForClient(updated, req.user.role));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
