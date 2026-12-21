import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, X } from 'lucide-react';
import { api } from '../../lib/api';
import { TASK_PRIORITY_META, TASK_STATUS_META, formatDate } from '../../lib/format';
import type { MyTaskItem, TaskStatus } from '../../types';

interface ProjectsMyTasksTabProps {
  isPrivileged: boolean;
  onError: (msg: string) => void;
}

export function ProjectsMyTasksTab({ isPrivileged, onError }: ProjectsMyTasksTabProps) {
  const [tasks, setTasks] = useState<MyTaskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [taskStatusFilter, setTaskStatusFilter] = useState('');
  const [showAllTasks, setShowAllTasks] = useState(false);

  const [timeModalTask, setTimeModalTask] = useState<MyTaskItem | null>(null);
  const [logHours, setLogHours] = useState('2');
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [logNotes, setLogNotes] = useState('');
  const [savingLog, setSavingLog] = useState(false);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    onError('');
    try {
      const params = new URLSearchParams();
      if (taskStatusFilter) params.set('status', taskStatusFilter);
      if (isPrivileged && showAllTasks) params.set('all', 'true');
      const qs = params.toString();
      const data = await api.get<MyTaskItem[]>(`/api/projects/my-tasks${qs ? `?${qs}` : ''}`);
      setTasks(data);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error cargando tareas');
    } finally {
      setLoading(false);
    }
  }, [taskStatusFilter, isPrivileged, showAllTasks, onError]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleQuickTaskStatus = async (task: MyTaskItem, status: TaskStatus) => {
    try {
      await api.patch(`/api/tasks/${task.id}`, { status });
      await loadTasks();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error actualizando tarea');
    }
  };

  const handleQuickLogTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timeModalTask) return;
    setSavingLog(true);
    try {
      await api.post(`/api/tasks/${timeModalTask.id}/time-logs`, {
        hours: Number(logHours),
        date: logDate || undefined,
        notes: logNotes.trim() || null,
      });
      setTimeModalTask(null);
      setLogNotes('');
      await loadTasks();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error registrando horas');
    } finally {
      setSavingLog(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={taskStatusFilter}
            onChange={(e) => setTaskStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-[#29A8DC] focus:outline-none"
          >
            <option value="">Todos los estados</option>
            {Object.entries(TASK_STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          {isPrivileged && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                checked={showAllTasks}
                onChange={(e) => setShowAllTasks(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#29A8DC]"
              />
              Ver tareas de todo el equipo
            </label>
          )}
        </div>

        <span className="text-xs text-slate-500">{tasks.length} tareas</span>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Cargando tareas...
        </div>
      ) : tasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No tenés tareas asignadas con estos filtros.
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((t) => {
            const prioMeta = TASK_PRIORITY_META[t.priority];
            const overdue =
              t.status !== 'COMPLETADA' && t.dueDate && new Date(t.dueDate).getTime() < Date.now();
            return (
              <div
                key={t.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/projects/${t.project.id}`}
                      className="font-mono text-xs font-bold text-[#29A8DC] hover:underline"
                    >
                      {t.project.code}
                    </Link>
                    <span className="text-xs text-slate-500">
                      {t.project.name} · {t.project.client.nombre}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${prioMeta.badgeClass}`}
                    >
                      {prioMeta.label}
                    </span>
                  </div>

                  <div className="text-sm font-bold text-[#112240]">{t.title}</div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    {t.phase && <span>Fase: {t.phase.name}</span>}
                    {t.assignee && <span>Resp: {t.assignee.nombre}</span>}
                    {t.dueDate && (
                      <span className={overdue ? 'font-semibold text-rose-600' : ''}>
                        Vence: {formatDate(t.dueDate)}
                      </span>
                    )}
                    <span>
                      Horas: {t.loggedHours}h / {t.estimatedHours}h · Avance: {t.progressPct}%
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={t.status}
                    onChange={(e) => handleQuickTaskStatus(t, e.target.value as TaskStatus)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#29A8DC] focus:outline-none"
                  >
                    {Object.entries(TASK_STATUS_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      setTimeModalTask(t);
                      setLogHours('2');
                      setLogNotes('');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#112240] hover:bg-slate-50"
                  >
                    <Clock className="h-3.5 w-3.5 text-[#29A8DC]" />
                    Cargar Horas
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {timeModalTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-[#112240]">Cargar Horas</h2>
              <button
                type="button"
                onClick={() => setTimeModalTask(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleQuickLogTime} className="mt-4 space-y-3">
              <div className="text-xs text-slate-500">
                Tarea: <span className="font-semibold text-[#112240]">{timeModalTask.title}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Horas *</label>
                  <input
                    required
                    type="number"
                    min="0.25"
                    max="24"
                    step="0.25"
                    value={logHours}
                    onChange={(e) => setLogHours(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Fecha</label>
                  <input
                    type="date"
                    value={logDate}
                    onChange={(e) => setLogDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Nota</label>
                <textarea
                  rows={2}
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder="Trabajo realizado..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTimeModalTask(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingLog}
                  className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4]"
                >
                  {savingLog ? 'Guardando...' : 'Registrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
