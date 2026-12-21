import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { TASK_PRIORITY_META, TASK_STATUS_META, formatDate } from '../../lib/format';
import type { ProjectTask, TaskStatus } from '../../types';
import type { ProjectTeamMember } from './types';

interface ProjectTaskRowProps {
  task: ProjectTask;
  team: ProjectTeamMember[];
  isPrivileged: boolean;
  onUpdateTask: (taskId: number, patch: Record<string, unknown>) => Promise<void>;
  onDeleteTask: (taskId: number) => Promise<void>;
  onLogTime: (taskId: number, hours: number, notes: string | null) => Promise<boolean>;
  onDeleteTimeLog: (logId: number) => Promise<void>;
}

export function ProjectTaskRow({
  task: t,
  team,
  isPrivileged,
  onUpdateTask,
  onDeleteTask,
  onLogTime,
  onDeleteTimeLog,
}: ProjectTaskRowProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [logHours, setLogHours] = useState('2');
  const [logNotes, setLogNotes] = useState('');
  const prioMeta = TASK_PRIORITY_META[t.priority];

  const handleSubmitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onLogTime(t.id, Number(logHours), logNotes.trim() || null);
    if (ok) {
      setLogHours('2');
      setLogNotes('');
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              className="text-left text-sm font-bold text-[#112240] hover:text-[#29A8DC]"
            >
              {t.title}
            </button>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${prioMeta.badgeClass}`}
            >
              {prioMeta.label}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            {isPrivileged ? (
              <label className="inline-flex items-center gap-1">
                <span>Resp:</span>
                <select
                  value={t.assigneeId ?? ''}
                  onChange={(e) =>
                    onUpdateTask(t.id, {
                      assigneeId: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs font-medium text-slate-700"
                >
                  <option value="">Sin asignar</option>
                  {team.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nombre}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span>Resp: {t.assignee?.nombre || 'Sin asignar'}</span>
            )}
            {t.dueDate && <span>Vence: {formatDate(t.dueDate)}</span>}
            <span>
              Horas: {t.loggedHours}h / {t.estimatedHours}h
            </span>
            <span>Avance: {t.progressPct}%</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={t.status}
            onChange={(e) => onUpdateTask(t.id, { status: e.target.value as TaskStatus })}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700"
          >
            {Object.entries(TASK_STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          <input
            type="number"
            min="0"
            max="100"
            step="10"
            value={t.progressPct}
            onChange={(e) =>
              onUpdateTask(t.id, {
                progressPct: Math.min(100, Math.max(0, Number(e.target.value))),
              })
            }
            title="Porcentaje de avance"
            className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-center text-xs"
          />

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Horas ({t.timeLogs?.length ?? 0})
          </button>

          {isPrivileged && (
            <button
              type="button"
              onClick={() => onDeleteTask(t.id)}
              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
          <form onSubmit={handleSubmitLog} className="flex flex-wrap items-center gap-2">
            <input
              required
              type="number"
              min="0.25"
              max="24"
              step="0.25"
              value={logHours}
              onChange={(e) => setLogHours(e.target.value)}
              placeholder="Horas"
              className="w-24 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
            />
            <input
              type="text"
              value={logNotes}
              onChange={(e) => setLogNotes(e.target.value)}
              placeholder="Detalle del trabajo realizado..."
              className="min-w-[180px] flex-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#29A8DC] px-3 py-1 text-xs font-semibold text-white hover:bg-[#2295c4]"
            >
              + Registrar horas
            </button>
          </form>

          {(t.timeLogs || []).length > 0 && (
            <div className="space-y-1">
              {(t.timeLogs || []).map((lg) => (
                <div
                  key={lg.id}
                  className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1 text-xs text-slate-600"
                >
                  <div>
                    <span className="font-semibold text-[#112240]">{lg.hours}h</span> ·{' '}
                    {lg.user?.nombre || 'Usuario'} · {formatDate(lg.date)}
                    {lg.notes ? ` — ${lg.notes}` : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteTimeLog(lg.id)}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
