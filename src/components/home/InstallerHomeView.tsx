import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Play, X } from 'lucide-react';
import { PROJECT_STATUS_META, TASK_PRIORITY_META, formatDate } from '../../lib/format';
import type { MyTaskItem, ProjectSummary, TaskStatus } from '../../types';

interface InstallerHomeViewProps {
  userName?: string;
  loading: boolean;
  error: string;
  myTasks: MyTaskItem[];
  projects: ProjectSummary[];
  onTaskStatus: (taskId: number, status: TaskStatus) => Promise<void>;
  onLogHours: (taskId: number, hours: number, notes: string | null) => Promise<void>;
}

export function InstallerHomeView({
  userName,
  loading,
  error,
  myTasks,
  projects,
  onTaskStatus,
  onLogHours,
}: InstallerHomeViewProps) {
  const [timeModalTask, setTimeModalTask] = useState<MyTaskItem | null>(null);
  const [logHours, setLogHours] = useState('2');
  const [logNotes, setLogNotes] = useState('');

  const pendingTasks = myTasks.filter((t) => t.status !== 'COMPLETADA');

  const handleSubmitHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timeModalTask) return;
    await onLogHours(timeModalTask.id, Number(logHours), logNotes.trim() || null);
    setTimeModalTask(null);
    setLogNotes('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#112240]">Hola, {userName}</h1>
        <p className="text-sm text-slate-500">
          Estas son tus tareas asignadas para hoy ({pendingTasks.length} pendientes).
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Cargando tus tareas...
        </div>
      ) : pendingTasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
          <div className="mt-2 text-base font-bold text-[#112240]">¡Estás al día!</div>
          <p className="mt-1 text-xs text-slate-500">
            No tenés tareas pendientes asignadas en este momento.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {pendingTasks.map((t) => {
            const prio = TASK_PRIORITY_META[t.priority];
            return (
              <div
                key={t.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    to={`/projects/${t.project.id}`}
                    className="font-mono text-xs font-bold text-[#29A8DC] hover:underline"
                  >
                    {t.project.code} · {t.project.client.nombre}
                  </Link>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${prio.badgeClass}`}
                  >
                    {prio.label}
                  </span>
                </div>

                <div className="mt-1.5 text-base font-bold text-[#112240]">{t.title}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {t.project.name}
                  {t.dueDate ? ` · Vence: ${formatDate(t.dueDate)}` : ''}
                  {` · ${t.loggedHours}h cargadas`}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {t.status === 'PENDIENTE' && (
                    <button
                      type="button"
                      onClick={() => onTaskStatus(t.id, 'EN_PROGRESO')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#29A8DC] px-4 py-2 text-xs font-semibold text-white"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Iniciar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onTaskStatus(t.id, 'COMPLETADA')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Completar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimeModalTask(t);
                      setLogHours('2');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#112240]"
                  >
                    <Clock className="h-3.5 w-3.5 text-[#29A8DC]" />+ Cargar Horas
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && projects.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#112240]">Mis Proyectos ({projects.length})</h2>
            <Link to="/projects" className="text-xs font-semibold text-[#29A8DC] hover:underline">
              Ver todos
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {projects.map((p) => {
              const st = PROJECT_STATUS_META[p.status];
              return (
                <Link
                  key={p.id}
                  to={`/projects/${p.id}`}
                  className="rounded-xl border border-slate-200 p-3.5 transition hover:border-[#29A8DC]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#29A8DC]">{p.code}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.badgeClass}`}
                    >
                      {st.label}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-sm font-bold text-[#112240]">{p.name}</div>
                  <div className="text-xs text-slate-500">{p.client.nombre}</div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {timeModalTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSubmitHours}
            className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#112240]">Cargar Horas</h3>
              <button type="button" onClick={() => setTimeModalTask(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="text-xs text-slate-500">{timeModalTask.title}</div>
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
            <input
              type="text"
              value={logNotes}
              onChange={(e) => setLogNotes(e.target.value)}
              placeholder="Qué realizaste (opcional)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#29A8DC] py-2 text-sm font-semibold text-white"
            >
              Guardar Horas
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
