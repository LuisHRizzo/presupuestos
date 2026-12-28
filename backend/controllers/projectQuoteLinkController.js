import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { logAudit } from '../lib/audit.js';
import { assertProjectUnlocked } from '../lib/security.js';
import { DEFAULT_PHASES } from '../lib/projectHelpers.js';
import { hydrateProjectFromQuote } from '../lib/projectQuoteSyncHelper.js';

const linkQuoteSchema = z.object({
  quoteId: z.coerce.number().int().positive('Presupuesto inválido.'),
  importMaterials: z.boolean().default(true),
  createDefaultPhases: z.boolean().default(true),
  updateBudget: z.boolean().default(false),
});

export async function linkQuoteToProject(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID de proyecto inválido.' });

    const existing = await assertProjectUnlocked(projectId, res);
    if (!existing) return;

    const parsed = linkQuoteSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const result = await hydrateProjectFromQuote(projectId, parsed.data.quoteId, {
      importMaterials: parsed.data.importMaterials,
      createDefaultPhases: parsed.data.createDefaultPhases,
      updateBudget: parsed.data.updateBudget,
    });

    await logAudit(req, {
      action: 'UPDATE',
      entityType: 'PROJECT',
      entityId: projectId,
      entityLabel: existing.code,
      projectId,
      summary: `${req.user.nombre} vinculó/sincronizó presupuesto ${result.quoteNumero} en ${existing.code} (+${result.materialsAdded} materiales, +${result.phasesCreated} fases)`,
    });

    res.json(result);
  } catch (error) {
    const status = error.message?.includes('no encontrado') ? 404 : 500;
    res.status(status).json({ error: error.message });
  }
}

export async function createDefaultProjectPhases(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID de proyecto inválido.' });

    const existing = await assertProjectUnlocked(projectId, res);
    if (!existing) return;

    const currentCount = await prisma.projectPhase.count({ where: { projectId } });
    if (currentCount > 0) {
      return res.json({ phasesCreated: 0 });
    }

    await prisma.projectPhase.createMany({
      data: DEFAULT_PHASES.map((ph) => ({ ...ph, projectId })),
    });

    await logAudit(req, {
      action: 'CREATE',
      entityType: 'PROJECT_PHASE',
      entityId: projectId,
      entityLabel: existing.code,
      projectId,
      summary: `${req.user.nombre} creó ${DEFAULT_PHASES.length} fases estándar en ${existing.code}`,
    });

    res.json({ phasesCreated: DEFAULT_PHASES.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
