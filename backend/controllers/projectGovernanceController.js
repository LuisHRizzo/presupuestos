import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { logAudit } from '../lib/audit.js';
import { assertProjectUnlocked, requireCriticalConfirmation } from '../lib/security.js';
import { canAccessProject } from '../lib/projectHelpers.js';

const activationSchema = z.object({
  action: z.enum(['save', 'complete', 'reopen']).default('save'),
  activationDocsVerified: z.boolean().optional(),
  activationCommercialVerified: z.boolean().optional(),
  activationHandoffVerified: z.boolean().optional(),
});

// ── PUT /api/projects/:id/activation ───────────────────
export async function updateProjectActivation(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const project = await assertProjectUnlocked(id, res);
    if (!project) return;

    const full = await prisma.project.findUnique({
      where: { id },
      include: {
        opportunity: { select: { hasPurchaseOrder: true } },
        quote: { select: { status: true } },
        tasks: { select: { id: true } },
      },
    });

    const parsed = activationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    if (d.action === 'reopen') {
      const conf = await requireCriticalConfirmation(req, res);
      if (!conf) return;

      const updated = await prisma.project.update({
        where: { id },
        data: {
          activationCompleted: false,
          activationCompletedAt: null,
          activationCompletedById: null,
        },
      });
      await logAudit(req, {
        action: 'UPDATE',
        entityType: 'PROJECT',
        entityId: id,
        entityLabel: full.code,
        projectId: id,
        summary: `${req.user.nombre} reabrió el checklist de activación de ${full.code} (${conf.justification})`,
      });
      return res.json(updated);
    }

    const docs = d.activationDocsVerified ?? full.activationDocsVerified;
    const commercial = d.activationCommercialVerified ?? full.activationCommercialVerified;
    const handoff = d.activationHandoffVerified ?? full.activationHandoffVerified;

    if (d.action === 'complete') {
      const missing = [];
      if (!docs) missing.push('Documentación y Orden de Compra verificadas');
      if (!commercial) missing.push('Condición comercial confirmada');
      if (!handoff) missing.push('Traspaso a equipo de obra confirmado');
      if (!full.pmId) missing.push('PM asignado');
      if (missing.length > 0) {
        return res.status(400).json({
          error: `Faltan requisitos para completar la activación: ${missing.join(', ')}.`,
        });
      }
    }

    const isCompleting = d.action === 'complete';
    const updated = await prisma.project.update({
      where: { id },
      data: {
        activationDocsVerified: docs,
        activationCommercialVerified: commercial,
        activationHandoffVerified: handoff,
        ...(isCompleting
          ? {
              activationCompleted: true,
              activationCompletedAt: new Date(),
              activationCompletedById: req.user.id,
            }
          : {}),
      },
    });

    if (isCompleting) {
      await logAudit(req, {
        action: 'APPROVE',
        entityType: 'PROJECT',
        entityId: id,
        entityLabel: full.code,
        projectId: id,
        summary: `${req.user.nombre} completó la activación "Listo para Obra" de ${full.code}`,
      });
    }

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PUT /api/projects/:id/lock (Solo ADMIN) ────────────
export async function toggleProjectLock(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.project.findUnique({
      where: { id },
      include: {
        tasks: { select: { assigneeId: true } },
        commissions: { select: { userId: true } },
      },
    });
    if (!existing || existing.deletedAt) {
      return res.status(404).json({ error: 'Proyecto no encontrado.' });
    }
    if (!canAccessProject(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para editar este proyecto.' });
    }

    const conf = await requireCriticalConfirmation(req, res);
    if (!conf) return;

    const locked = Boolean(req.body?.locked);
    const updated = await prisma.project.update({
      where: { id },
      data: locked
        ? {
            isLocked: true,
            lockedAt: new Date(),
            lockedById: req.user.id,
            lockReason: conf.justification,
          }
        : {
            isLocked: false,
            lockedAt: null,
            lockedById: null,
            lockReason: null,
          },
    });

    await logAudit(req, {
      action: locked ? 'APPROVE' : 'UPDATE',
      entityType: 'PROJECT',
      entityId: id,
      entityLabel: existing.code,
      projectId: id,
      summary: `${req.user.nombre} ${locked ? 'bloqueó administrativamente' : 'desbloqueó'} el proyecto ${existing.code} (${conf.justification})`,
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
