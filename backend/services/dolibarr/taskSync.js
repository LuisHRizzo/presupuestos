import prisma from '../../lib/prisma.js';
import { DEFAULT_PHASES } from '../../lib/projectHelpers.js';
import {
  dolibarrFetchAllPages,
  dolibarrRequest,
  fromUnixSeconds,
  sanitizeForLatin1,
  toUnixSeconds,
} from './client.js';

export function mapDolibarrTaskStatus(progressPct) {
  const pct = Number(progressPct) || 0;
  if (pct >= 100) return 'COMPLETADA';
  if (pct > 0) return 'EN_PROGRESO';
  return 'PENDIENTE';
}

export async function pushAllTasksToDolibarr({ projectId = null } = {}) {
  const tasks = await prisma.projectTask.findMany({
    where: {
      ...(projectId ? { projectId } : {}),
      project: { deletedAt: null, dolibarrId: { not: null } },
    },
    include: {
      project: { select: { id: true, code: true, dolibarrId: true } },
    },
    orderBy: [{ projectId: 'asc' }, { order: 'asc' }, { id: 'asc' }],
  });

  let pushed = 0;
  const errors = [];

  for (const task of tasks) {
    try {
      const payload = {
        fk_project: task.project.dolibarrId,
        ref: sanitizeForLatin1(`TSK-${task.id}`),
        label: sanitizeForLatin1(task.title),
        description: sanitizeForLatin1(task.description || ''),
        progress: Math.min(100, Math.max(0, Number(task.progressPct) || 0)),
        planned_workload: Math.max(0, Math.round((Number(task.estimatedHours) || 0) * 3600)),
        ...(toUnixSeconds(task.startDate) ? { date_start: toUnixSeconds(task.startDate) } : {}),
        ...(toUnixSeconds(task.dueDate) ? { date_end: toUnixSeconds(task.dueDate) } : {}),
      };

      let dolibarrId = task.dolibarrId;
      if (dolibarrId) {
        await dolibarrRequest(`/tasks/${dolibarrId}`, { method: 'PUT', body: payload });
      } else {
        const createdId = await dolibarrRequest('/tasks', { method: 'POST', body: payload });
        dolibarrId = Number(createdId?.id ?? createdId);
        if (!dolibarrId || Number.isNaN(dolibarrId)) {
          throw new Error('Dolibarr no devolvió un ID válido al crear la tarea.');
        }
      }

      await prisma.projectTask.update({
        where: { id: task.id },
        data: { dolibarrId, dolibarrSyncedAt: new Date() },
      });
      pushed += 1;
    } catch (err) {
      errors.push({ taskId: task.id, title: task.title, error: err.message });
    }
  }

  return { total: tasks.length, pushed, errors };
}

export async function pullTasksFromDolibarr({ projectId = null } = {}) {
  const projects = await prisma.project.findMany({
    where: {
      deletedAt: null,
      dolibarrId: { not: null },
      ...(projectId ? { id: projectId } : {}),
    },
    include: {
      phases: { orderBy: { order: 'asc' }, select: { id: true } },
      tasks: { select: { id: true, title: true, dolibarrId: true } },
    },
  });

  const projectByDolibarrId = new Map(projects.map((p) => [p.dolibarrId, p]));
  const remoteTasks = await dolibarrFetchAllPages('/tasks', {
    limit: 200,
    query: { sortfield: 't.rowid', sortorder: 'ASC' },
  });

  let created = 0;
  let updated = 0;
  let skippedWithoutProject = 0;
  const now = new Date();

  for (const rt of remoteTasks) {
    const dolibarrId = Number(rt?.id);
    const fkProject = Number(rt?.fk_project);
    const title = sanitizeForLatin1(rt?.label || rt?.ref || '');
    if (!dolibarrId || !title) continue;

    const localProject = fkProject ? projectByDolibarrId.get(fkProject) : null;
    if (!localProject) {
      skippedWithoutProject += 1;
      continue;
    }

    if (localProject.phases.length === 0) {
      await prisma.projectPhase.createMany({
        data: DEFAULT_PHASES.map((ph) => ({ ...ph, projectId: localProject.id })),
      });
      localProject.phases = await prisma.projectPhase.findMany({
        where: { projectId: localProject.id },
        orderBy: { order: 'asc' },
        select: { id: true },
      });
    }

    const progressPct = Math.min(100, Math.max(0, parseInt(rt?.progress, 10) || 0));
    const status = mapDolibarrTaskStatus(progressPct);
    const estimatedHours = Math.round(((Number(rt?.planned_workload) || 0) / 3600) * 100) / 100;
    const description = sanitizeForLatin1(rt?.description || '') || null;
    const startDate = fromUnixSeconds(rt?.date_start);
    const dueDate = fromUnixSeconds(rt?.date_end);

    const existing =
      localProject.tasks.find((t) => t.dolibarrId === dolibarrId) ||
      localProject.tasks.find((t) => t.title.trim().toLowerCase() === title.trim().toLowerCase());

    if (existing) {
      await prisma.projectTask.update({
        where: { id: existing.id },
        data: {
          dolibarrId,
          dolibarrSyncedAt: now,
          status,
          progressPct,
          estimatedHours: estimatedHours > 0 ? estimatedHours : undefined,
          description: description || undefined,
          startDate: startDate || undefined,
          dueDate: dueDate || undefined,
        },
      });
      existing.dolibarrId = dolibarrId;
      updated += 1;
    } else {
      const createdTask = await prisma.projectTask.create({
        data: {
          projectId: localProject.id,
          phaseId: localProject.phases[0]?.id ?? null,
          title,
          description,
          status,
          progressPct,
          estimatedHours,
          startDate,
          dueDate,
          order: localProject.tasks.length + 1,
          dolibarrId,
          dolibarrSyncedAt: now,
        },
        select: { id: true, title: true, dolibarrId: true },
      });
      localProject.tasks.push(createdTask);
      created += 1;
    }
  }

  return { fetched: remoteTasks.length, created, updated, skippedWithoutProject };
}
