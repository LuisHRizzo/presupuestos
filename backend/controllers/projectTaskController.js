import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { canViewRealCosts, round2 } from '../lib/pricing.js';
import { diffFields, logAudit } from '../lib/audit.js';
import { assertProjectUnlocked } from '../lib/security.js';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  optionalDateSchema,
  projectScopeForUser,
} from '../lib/projectHelpers.js';

const createTaskSchema = z.object({
  phaseId: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().trim().min(2, 'El título de la tarea es requerido'),
  description: z.string().trim().nullable().optional(),
  status: z.enum(TASK_STATUSES).default('PENDIENTE'),
  priority: z.enum(TASK_PRIORITIES).default('MEDIA'),
  assigneeId: z.coerce.number().int().positive().nullable().optional(),
  dependsOnTaskId: z.coerce.number().int().positive().nullable().optional(),
  startDate: optionalDateSchema,
  dueDate: optionalDateSchema,
  progressPct: z.coerce.number().int().min(0).max(100).default(0),
  estimatedHours: z.coerce.number().min(0).default(0),
  order: z.coerce.number().int().min(0).default(0),
});

const updateTaskSchema = createTaskSchema.partial().extend({
  cascadeDependents: z.boolean().optional(),
});

const timeLogSchema = z.object({
  hours: z.coerce.number().positive('Las horas deben ser mayores a 0').max(24),
  date: optionalDateSchema,
  notes: z.string().trim().max(500).nullable().optional(),
});

// ── GET /api/projects/my-tasks ─────────────────────────
export async function listMyTasks(req, res) {
  try {
    const isPrivileged = canViewRealCosts(req.user.role);
    const showAll = isPrivileged && req.query.all === 'true';
    const status = String(req.query.status || '').trim();
    const assigneeIdParam = req.query.assigneeId ? parseInt(req.query.assigneeId, 10) : null;

    const where = {
      project: projectScopeForUser(req.user),
      ...(showAll
        ? assigneeIdParam && !Number.isNaN(assigneeIdParam)
          ? { assigneeId: assigneeIdParam }
          : {}
        : { assigneeId: req.user.id }),
      ...(TASK_STATUSES.includes(status) ? { status } : {}),
    };

    const tasks = await prisma.projectTask.findMany({
      where,
      include: {
        project: {
          select: {
            id: true,
            code: true,
            name: true,
            status: true,
            client: { select: { id: true, nombre: true } },
          },
        },
        phase: { select: { id: true, name: true } },
        assignee: { select: { id: true, nombre: true, email: true } },
        _count: { select: { timeLogs: true } },
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { updatedAt: 'desc' }],
    });

    res.json(tasks);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function createTask(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });
    if (!(await assertProjectUnlocked(projectId, res))) return;

    const parsed = createTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const task = await prisma.projectTask.create({
      data: {
        projectId,
        phaseId: d.phaseId ?? null,
        title: d.title,
        description: d.description || null,
        status: d.status,
        priority: d.priority,
        assigneeId: d.assigneeId ?? null,
        dependsOnTaskId: d.dependsOnTaskId ?? null,
        startDate: d.startDate ?? null,
        dueDate: d.dueDate ?? null,
        progressPct: d.status === 'COMPLETADA' ? 100 : d.progressPct,
        estimatedHours: round2(d.estimatedHours),
        order: d.order,
      },
      include: {
        assignee: { select: { id: true, nombre: true, role: true } },
        phase: { select: { id: true, name: true } },
      },
    });
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'TASK',
      entityId: task.id,
      entityLabel: task.title,
      projectId,
      summary: `${req.user.nombre} creó la tarea "${task.title}"${task.assignee ? ` (asignada a ${task.assignee.nombre})` : ''}`,
    });
    res.status(201).json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function updateTask(req, res) {
  try {
    const taskId = parseInt(req.params.taskId, 10);
    if (Number.isNaN(taskId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.projectTask.findUnique({ where: { id: taskId } });
    if (!existing) return res.status(404).json({ error: 'Tarea no encontrada.' });
    if (!(await assertProjectUnlocked(existing.projectId, res))) return;

    const isPrivileged = canViewRealCosts(req.user.role);
    if (!isPrivileged && existing.assigneeId !== req.user.id) {
      return res.status(403).json({ error: 'No tenés permisos para editar esta tarea.' });
    }

    const parsed = updateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    if (d.dependsOnTaskId !== undefined && d.dependsOnTaskId !== null) {
      if (d.dependsOnTaskId === taskId) {
        return res.status(400).json({ error: 'Una tarea no puede depender de sí misma.' });
      }
      const depTask = await prisma.projectTask.findUnique({
        where: { id: d.dependsOnTaskId },
        select: { projectId: true },
      });
      if (!depTask || depTask.projectId !== existing.projectId) {
        return res
          .status(400)
          .json({ error: 'La tarea predecesora debe pertenecer al mismo proyecto.' });
      }
    }

    let nextProgress = d.progressPct;
    if (d.status === 'COMPLETADA' && nextProgress === undefined) {
      nextProgress = 100;
    } else if (d.status === 'PENDIENTE' && nextProgress === undefined) {
      nextProgress = 0;
    }

    const payload = isPrivileged
      ? {
          ...(d.phaseId !== undefined ? { phaseId: d.phaseId } : {}),
          ...(d.title !== undefined ? { title: d.title } : {}),
          ...(d.description !== undefined ? { description: d.description || null } : {}),
          ...(d.status !== undefined ? { status: d.status } : {}),
          ...(d.priority !== undefined ? { priority: d.priority } : {}),
          ...(d.assigneeId !== undefined ? { assigneeId: d.assigneeId } : {}),
          ...(d.dependsOnTaskId !== undefined ? { dependsOnTaskId: d.dependsOnTaskId } : {}),
          ...(d.startDate !== undefined ? { startDate: d.startDate } : {}),
          ...(d.dueDate !== undefined ? { dueDate: d.dueDate } : {}),
          ...(nextProgress !== undefined ? { progressPct: nextProgress } : {}),
          ...(d.estimatedHours !== undefined ? { estimatedHours: round2(d.estimatedHours) } : {}),
          ...(d.order !== undefined ? { order: d.order } : {}),
        }
      : {
          ...(d.status !== undefined ? { status: d.status } : {}),
          ...(nextProgress !== undefined ? { progressPct: nextProgress } : {}),
        };

    const updated = await prisma.$transaction(async (tx) => {
      const mainUpdated = await tx.projectTask.update({
        where: { id: taskId },
        data: payload,
        include: {
          assignee: { select: { id: true, nombre: true, role: true } },
          phase: { select: { id: true, name: true } },
        },
      });

      if (isPrivileged && d.cascadeDependents && mainUpdated.dueDate) {
        const allTasks = await tx.projectTask.findMany({
          where: { projectId: existing.projectId },
          select: { id: true, dependsOnTaskId: true, startDate: true, dueDate: true },
        });
        const taskMap = new Map(allTasks.map((t) => [t.id, { ...t }]));
        taskMap.set(mainUpdated.id, {
          id: mainUpdated.id,
          dependsOnTaskId: mainUpdated.dependsOnTaskId,
          startDate: mainUpdated.startDate,
          dueDate: mainUpdated.dueDate,
        });

        const queue = [mainUpdated.id];
        const visited = new Set([mainUpdated.id]);

        while (queue.length > 0) {
          const predId = queue.shift();
          const pred = taskMap.get(predId);
          if (!pred?.dueDate) continue;

          for (const candidate of taskMap.values()) {
            if (candidate.dependsOnTaskId !== predId || visited.has(candidate.id)) continue;
            visited.add(candidate.id);

            const predEnd = new Date(pred.dueDate);
            const curStart = candidate.startDate ? new Date(candidate.startDate) : null;
            const curEnd = candidate.dueDate ? new Date(candidate.dueDate) : null;

            if (!curStart || curStart < predEnd) {
              const durationMs =
                curStart && curEnd && curEnd > curStart
                  ? curEnd.getTime() - curStart.getTime()
                  : 2 * 24 * 60 * 60 * 1000;
              const newStart = predEnd;
              const newEnd = new Date(predEnd.getTime() + durationMs);

              await tx.projectTask.update({
                where: { id: candidate.id },
                data: { startDate: newStart, dueDate: newEnd },
              });
              candidate.startDate = newStart;
              candidate.dueDate = newEnd;
              queue.push(candidate.id);
            }
          }
        }
      }

      return mainUpdated;
    });

    res.json(updated);
    await logAudit(req, {
      action: d.status && d.status !== existing.status ? 'STATUS_CHANGE' : 'UPDATE',
      entityType: 'TASK',
      entityId: updated.id,
      entityLabel: updated.title,
      projectId: updated.projectId,
      summary: `${req.user.nombre} actualizó la tarea "${updated.title}"`,
      changes: diffFields(existing, updated, [
        'status',
        'assigneeId',
        'progressPct',
        'startDate',
        'dueDate',
      ]),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function deleteTask(req, res) {
  try {
    const taskId = parseInt(req.params.taskId, 10);
    if (Number.isNaN(taskId)) return res.status(400).json({ error: 'ID inválido.' });
    const existing = await prisma.projectTask.findUnique({ where: { id: taskId } });
    await prisma.projectTask.delete({ where: { id: taskId } });
    if (existing) {
      await logAudit(req, {
        action: 'DELETE',
        entityType: 'TASK',
        entityId: taskId,
        entityLabel: existing.title,
        projectId: existing.projectId,
        summary: `${req.user.nombre} eliminó la tarea "${existing.title}"`,
      });
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── HORAS (TaskTimeLog) ────────────────────────────────
export async function logTaskTime(req, res) {
  try {
    const taskId = parseInt(req.params.taskId, 10);
    if (Number.isNaN(taskId)) return res.status(400).json({ error: 'ID inválido.' });

    const task = await prisma.projectTask.findUnique({ where: { id: taskId } });
    if (!task) return res.status(404).json({ error: 'Tarea no encontrada.' });
    if (!(await assertProjectUnlocked(task.projectId, res))) return;

    if (!canViewRealCosts(req.user.role) && task.assigneeId !== req.user.id) {
      return res.status(403).json({ error: 'No tenés permisos para cargar horas en esta tarea.' });
    }

    const parsed = timeLogSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const log = await tx.taskTimeLog.create({
        data: {
          taskId,
          userId: req.user.id,
          hours: round2(parsed.data.hours),
          date: parsed.data.date ?? new Date(),
          notes: parsed.data.notes || null,
        },
        include: { user: { select: { id: true, nombre: true } } },
      });

      const agg = await tx.taskTimeLog.aggregate({
        where: { taskId },
        _sum: { hours: true },
      });

      const updatedTask = await tx.projectTask.update({
        where: { id: taskId },
        data: { loggedHours: round2(agg._sum.hours ?? 0) },
      });

      return { log, loggedHours: updatedTask.loggedHours };
    });

    res.status(201).json(result);
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'TIME_LOG',
      entityId: result.log.id,
      entityLabel: task.title,
      projectId: task.projectId,
      summary: `${req.user.nombre} registró ${parsed.data.hours}h en "${task.title}"`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function deleteTaskTimeLog(req, res) {
  try {
    const logId = parseInt(req.params.logId, 10);
    if (Number.isNaN(logId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.taskTimeLog.findUnique({ where: { id: logId } });
    if (!existing) return res.status(404).json({ error: 'Registro de horas no encontrado.' });

    if (!canViewRealCosts(req.user.role) && existing.userId !== req.user.id) {
      return res.status(403).json({ error: 'No tenés permisos para eliminar este registro.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.taskTimeLog.delete({ where: { id: logId } });
      const agg = await tx.taskTimeLog.aggregate({
        where: { taskId: existing.taskId },
        _sum: { hours: true },
      });
      await tx.projectTask.update({
        where: { id: existing.taskId },
        data: { loggedHours: round2(agg._sum.hours ?? 0) },
      });
    });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
