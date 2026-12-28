import React, { useMemo, useState } from 'react';
import { Flag, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { TASK_PRIORITY_META } from '../../lib/format';
import { ProjectTaskRow } from './ProjectTaskRow';
import type { ProjectDetail, TaskPriority } from '../../types';
import type { ProjectTeamMember } from './types';

interface ProjectTasksTabProps {
  project: ProjectDetail;
  team: ProjectTeamMember[];
  isPrivileged: boolean;
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
}

export function ProjectTasksTab({
  project,
  team,
  isPrivileged,
  onReload,
  onError,
}: ProjectTasksTabProps) {
  const [newPhaseName, setNewPhaseName] = useState('');
  const [newPhaseMilestone, setNewPhaseMilestone] = useState(false);
  const [creatingDefaultPhases, setCreatingDefaultPhases] = useState(false);

  const [taskTitle, setTaskTitle] = useState('');
  const [taskPhaseId, setTaskPhaseId] = useState<number | ''>('');
  const [taskAssigneeId, setTaskAssigneeId] = useState<number | ''>('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('MEDIA');
  const [taskDue, setTaskDue] = useState('');
  const [taskHours, setTaskHours] = useState('4');

  const tasksByPhase = useMemo(() => {
    const groups = project.phases.map((ph) => ({
      phase: ph,
      tasks: project.tasks.filter((t) => t.phaseId === ph.id),
    }));
    const unphased = project.tasks.filter((t) => !t.phaseId);
    return { groups, unphased };
  }, [project]);

  const handleAddPhase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhaseName.trim()) return;
    try {
      await api.post(`/api/projects/${project.id}/phases`, {
        name: newPhaseName.trim(),
        order: project.phases.length + 1,
        isMilestone: newPhaseMilestone,
      });
      setNewPhaseName('');
      setNewPhaseMilestone(false);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error creando fase');
    }
  };

  const handleDeletePhase = async (phaseId: number) => {
    if (!window.confirm('¿Eliminar esta fase? Las tareas quedarán sin fase asignada.')) return;
    try {
      await api.delete(`/api/phases/${phaseId}`);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error eliminando fase');
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    try {
      await api.post(`/api/projects/${project.id}/tasks`, {
        title: taskTitle.trim(),
        phaseId: taskPhaseId || null,
        assigneeId: taskAssigneeId || null,
        priority: taskPriority,
        startDate: null,
        dueDate: taskDue || null,
        estimatedHours: Number(taskHours) || 0,
      });
      setTaskTitle('');
      setTaskDue('');
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error creando tarea');
    }
  };

  const handleUpdateTask = async (taskId: number, patch: Record<string, unknown>) => {
    try {
      await api.patch(`/api/tasks/${taskId}`, patch);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error actualizando tarea');
    }
  };

  const handleDeleteTask = async (taskId: number) => {
    if (!window.confirm('¿Eliminar esta tarea?')) return;
    try {
      await api.delete(`/api/tasks/${taskId}`);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error eliminando tarea');
    }
  };

  const handleLogTime = async (taskId: number, hours: number, notes: string | null) => {
    try {
      await api.post(`/api/tasks/${taskId}/time-logs`, { hours, notes });
      await onReload();
      return true;
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error cargando horas');
      return false;
    }
  };

  const handleDeleteTimeLog = async (logId: number) => {
    try {
      await api.delete(`/api/time-logs/${logId}`);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error eliminando registro de horas');
    }
  };

  const handleCreateDefaultPhases = async () => {
    setCreatingDefaultPhases(true);
    try {
      await api.post(`/api/projects/${project.id}/default-phases`, {});
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error creando fases estándar');
    } finally {
      setCreatingDefaultPhases(false);
    }
  };

  return (
    <div className="space-y-6">
      {isPrivileged && project.phases.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span>
            Este proyecto todavía no tiene fases creadas para organizar tareas ni el Gantt.
          </span>
          <button
            type="button"
            disabled={creatingDefaultPhases}
            onClick={handleCreateDefaultPhases}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#071A2B] px-3.5 py-1.5 font-semibold text-white hover:bg-[#0C3A5E] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5 text-[#29A8DC]" />
            {creatingDefaultPhases ? 'Creando...' : 'Crear fases estándar IOTEK'}
          </button>
        </div>
      )}
      {isPrivileged && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <form
            onSubmit={handleAddPhase}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3"
          >
            <input
              required
              type="text"
              value={newPhaseName}
              onChange={(e) => setNewPhaseName(e.target.value)}
              placeholder="Nueva fase (ej: 6. Pruebas finales)..."
              className="min-w-[180px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
            />
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={newPhaseMilestone}
                onChange={(e) => setNewPhaseMilestone(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Hito
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[#112240] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1a3461]"
            >
              <Plus className="h-3.5 w-3.5" />
              Fase
            </button>
          </form>

          <form
            onSubmit={handleAddTask}
            className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-6"
          >
            <input
              required
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Nueva tarea..."
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm sm:col-span-3"
            />
            <select
              value={taskPhaseId}
              onChange={(e) => setTaskPhaseId(e.target.value ? Number(e.target.value) : '')}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs sm:col-span-3"
            >
              <option value="">Sin fase</option>
              {project.phases.map((ph) => (
                <option key={ph.id} value={ph.id}>
                  {ph.name}
                </option>
              ))}
            </select>
            <select
              value={taskAssigneeId}
              onChange={(e) => setTaskAssigneeId(e.target.value ? Number(e.target.value) : '')}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs sm:col-span-2"
            >
              <option value="">Sin asignar</option>
              {team.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre}
                </option>
              ))}
            </select>
            <select
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            >
              {Object.entries(TASK_PRIORITY_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={taskDue}
              onChange={(e) => setTaskDue(e.target.value)}
              title="Fecha límite"
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            />
            <input
              type="number"
              min="0"
              step="0.5"
              value={taskHours}
              onChange={(e) => setTaskHours(e.target.value)}
              title="Horas estimadas"
              placeholder="Hs"
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
            >
              <Plus className="h-3.5 w-3.5" />
              Tarea
            </button>
          </form>
        </div>
      )}

      {tasksByPhase.groups.map(({ phase, tasks }) => (
        <div
          key={phase.id}
          className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[#112240]">{phase.name}</h3>
              {phase.isMilestone && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                  <Flag className="h-3 w-3" />
                  Hito
                </span>
              )}
              <span className="text-xs text-slate-400">({tasks.length})</span>
            </div>
            {isPrivileged && (
              <button
                type="button"
                onClick={() => handleDeletePhase(phase.id)}
                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {tasks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-white/60 py-4 text-center text-xs text-slate-400">
              Sin tareas en esta fase.
            </div>
          ) : (
            <div className="space-y-2">
              {tasks.map((t) => (
                <ProjectTaskRow
                  key={t.id}
                  task={t}
                  team={team}
                  isPrivileged={isPrivileged}
                  onUpdateTask={handleUpdateTask}
                  onDeleteTask={handleDeleteTask}
                  onLogTime={handleLogTime}
                  onDeleteTimeLog={handleDeleteTimeLog}
                />
              ))}
            </div>
          )}
        </div>
      ))}

      {tasksByPhase.unphased.length > 0 && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <h3 className="text-sm font-bold text-[#112240]">Tareas sin fase</h3>
          <div className="space-y-2">
            {tasksByPhase.unphased.map((t) => (
              <ProjectTaskRow
                key={t.id}
                task={t}
                team={team}
                isPrivileged={isPrivileged}
                onUpdateTask={handleUpdateTask}
                onDeleteTask={handleDeleteTask}
                onLogTime={handleLogTime}
                onDeleteTimeLog={handleDeleteTimeLog}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
