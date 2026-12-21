import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { logAudit } from '../lib/audit.js';
import { assertProjectUnlocked } from '../lib/security.js';
import { GANTT_TEMPLATES, optionalDateSchema } from '../lib/projectHelpers.js';

const phaseSchema = z.object({
  name: z.string().trim().min(2, 'El nombre de la fase es requerido'),
  order: z.coerce.number().int().min(0).default(0),
  isMilestone: z.boolean().default(false),
  startDate: optionalDateSchema,
  endDate: optionalDateSchema,
});

const updatePhaseSchema = phaseSchema.partial();

const applyTemplateSchema = z.object({
  templateKey: z.enum(['CCTV_ESTANDAR', 'CONTROL_ACCESOS', 'DOMOTICA']),
  startDate: optionalDateSchema,
});

export async function createPhase(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });
    if (!(await assertProjectUnlocked(projectId, res))) return;

    const parsed = phaseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const phase = await prisma.projectPhase.create({
      data: {
        projectId,
        name: parsed.data.name,
        order: parsed.data.order,
        isMilestone: parsed.data.isMilestone,
        startDate: parsed.data.startDate ?? null,
        endDate: parsed.data.endDate ?? null,
      },
    });
    res.status(201).json(phase);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function updatePhase(req, res) {
  try {
    const phaseId = parseInt(req.params.phaseId, 10);
    if (Number.isNaN(phaseId)) return res.status(400).json({ error: 'ID inválido.' });

    const parsed = updatePhaseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const updated = await prisma.projectPhase.update({
      where: { id: phaseId },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.order !== undefined ? { order: d.order } : {}),
        ...(d.isMilestone !== undefined ? { isMilestone: d.isMilestone } : {}),
        ...(d.startDate !== undefined ? { startDate: d.startDate } : {}),
        ...(d.endDate !== undefined ? { endDate: d.endDate } : {}),
      },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function deletePhase(req, res) {
  try {
    const phaseId = parseInt(req.params.phaseId, 10);
    if (Number.isNaN(phaseId)) return res.status(400).json({ error: 'ID inválido.' });
    await prisma.projectPhase.delete({ where: { id: phaseId } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/projects/:id/apply-template ──────────────
export async function applyProjectTemplate(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });
    if (!(await assertProjectUnlocked(projectId, res))) return;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: { phases: true },
    });
    if (!project || project.deletedAt) {
      return res.status(404).json({ error: 'Proyecto no encontrado.' });
    }

    const parsed = applyTemplateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const template = GANTT_TEMPLATES[parsed.data.templateKey];
    const baseDate = parsed.data.startDate ?? project.startDate ?? new Date();
    const baseMs = Date.UTC(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth(),
      baseDate.getUTCDate(),
      12,
      0,
      0,
    );
    const dayMs = 24 * 60 * 60 * 1000;

    await prisma.$transaction(async (tx) => {
      let lastTaskId = null;
      let maxEndDate = null;
      let phaseOrder = (project.phases?.length || 0) + 1;
      let taskOrder = 1;

      for (const phSpec of template.phases) {
        const firstTask = phSpec.tasks[0];
        const lastTask = phSpec.tasks[phSpec.tasks.length - 1];
        const phStart = new Date(baseMs + firstTask.offsetDays * dayMs);
        const phEnd = new Date(baseMs + (lastTask.offsetDays + lastTask.durationDays) * dayMs);

        const createdPhase = await tx.projectPhase.create({
          data: {
            projectId,
            name: phSpec.name,
            order: phaseOrder++,
            isMilestone: phSpec.isMilestone,
            startDate: phStart,
            endDate: phEnd,
          },
        });

        for (const tSpec of phSpec.tasks) {
          const tStart = new Date(baseMs + tSpec.offsetDays * dayMs);
          const tEnd = new Date(baseMs + (tSpec.offsetDays + tSpec.durationDays) * dayMs);
          if (!maxEndDate || tEnd > maxEndDate) maxEndDate = tEnd;

          const createdTask = await tx.projectTask.create({
            data: {
              projectId,
              phaseId: createdPhase.id,
              title: tSpec.title,
              status: 'PENDIENTE',
              priority: 'MEDIA',
              dependsOnTaskId: tSpec.dependsOnPrev ? lastTaskId : null,
              startDate: tStart,
              dueDate: tEnd,
              estimatedHours: tSpec.estimatedHours,
              order: taskOrder++,
            },
          });
          lastTaskId = createdTask.id;
        }
      }

      await tx.project.update({
        where: { id: projectId },
        data: {
          ...(!project.startDate ? { startDate: new Date(baseMs) } : {}),
          ...(!project.targetEndDate && maxEndDate ? { targetEndDate: maxEndDate } : {}),
        },
      });
    });

    await logAudit(req, {
      action: 'TEMPLATE',
      entityType: 'PROJECT',
      entityId: projectId,
      entityLabel: project.code,
      projectId,
      summary: `${req.user.nombre} aplicó la plantilla "${template.label}" en ${project.code}`,
    });

    res.status(201).json({ success: true, template: template.label });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── GET /api/projects/resource-load ────────────────────
export async function getResourceLoad(req, res) {
  try {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const defaultFrom = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday, 0, 0, 0),
    );
    const defaultTo = new Date(defaultFrom.getTime() + 27 * 24 * 60 * 60 * 1000);

    const from = req.query.from ? new Date(`${req.query.from}T00:00:00Z`) : defaultFrom;
    const to = req.query.to ? new Date(`${req.query.to}T23:59:59Z`) : defaultTo;

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return res.status(400).json({ error: 'Rango de fechas inválido.' });
    }

    const users = await prisma.user.findMany({
      where: { activo: true },
      select: {
        id: true,
        nombre: true,
        role: true,
        assignedTasks: {
          where: {
            project: { deletedAt: null },
            status: { not: 'COMPLETADA' },
            startDate: { not: null, lte: to },
            dueDate: { not: null, gte: from },
          },
          orderBy: { startDate: 'asc' },
          include: {
            project: {
              select: {
                id: true,
                code: true,
                name: true,
                client: { select: { nombre: true } },
              },
            },
          },
        },
      },
      orderBy: [{ role: 'asc' }, { nombre: 'asc' }],
    });

    res.json({
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      users,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
