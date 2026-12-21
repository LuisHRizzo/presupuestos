import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../lib/api';
import { TASK_STATUS_META } from '../../lib/format';
import type { ProjectTask, Role, TaskStatus } from '../../types';
import { DAY_MS, formatUtcYmd, todayUtcMs } from './ganttUtils';

interface GanttEditTaskModalProps {
  task: ProjectTask | null;
  allTasks: ProjectTask[];
  team: { id: number; nombre: string; role: Role }[];
  isPrivileged: boolean;
  cascadeDependents: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}

export function GanttEditTaskModal({
  task,
  allTasks,
  team,
  isPrivileged,
  cascadeDependents,
  onClose,
  onSaved,
  onError,
}: GanttEditTaskModalProps) {
  const [editStart, setEditStart] = useState('');
  const [editDue, setEditDue] = useState('');
  const [editDepId, setEditDepId] = useState<number | ''>('');
  const [editAssigneeId, setEditAssigneeId] = useState<number | ''>('');
  const [editStatus, setEditStatus] = useState<TaskStatus>('PENDIENTE');
  const [editProgress, setEditProgress] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!task) return;
    const fallbackStart = formatUtcYmd(todayUtcMs());
    const fallbackDue = formatUtcYmd(todayUtcMs() + 2 * DAY_MS);
    setEditStart(task.startDate ? task.startDate.slice(0, 10) : fallbackStart);
    setEditDue(task.dueDate ? task.dueDate.slice(0, 10) : fallbackDue);
    setEditDepId(task.dependsOnTaskId ?? '');
    setEditAssigneeId(task.assigneeId ?? '');
    setEditStatus(task.status);
    setEditProgress(task.progressPct);
  }, [task]);

  if (!task) return null;

  const handleSaveTaskModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError('');
    try {
      await api.patch(`/api/tasks/${task.id}`, {
        startDate: editStart || null,
        dueDate: editDue || null,
        dependsOnTaskId: editDepId || null,
        assigneeId: editAssigneeId || null,
        status: editStatus,
        progressPct: Number(editProgress),
        cascadeDependents,
      });
      onClose();
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error guardando tarea');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleSaveTaskModal}
        className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="text-base font-bold text-[#112240]">{task.title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Inicio</label>
            <input
              type="date"
              disabled={!isPrivileged}
              value={editStart}
              onChange={(e) => setEditStart(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Fin</label>
            <input
              type="date"
              disabled={!isPrivileged}
              value={editDue}
              onChange={(e) => setEditDue(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
        </div>

        {isPrivileged && (
          <>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Depende de (Fin-a-Inicio)
              </label>
              <select
                value={editDepId}
                onChange={(e) => setEditDepId(e.target.value ? Number(e.target.value) : '')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Sin dependencia</option>
                {allTasks
                  .filter((tk) => tk.id !== task.id)
                  .map((tk) => (
                    <option key={tk.id} value={tk.id}>
                      {tk.title}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Responsable</label>
              <select
                value={editAssigneeId}
                onChange={(e) => setEditAssigneeId(e.target.value ? Number(e.target.value) : '')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Sin asignar</option>
                {team.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Estado</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as TaskStatus)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {Object.entries(TASK_STATUS_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Avance (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="5"
              value={editProgress}
              onChange={(e) => setEditProgress(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4]"
          >
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  );
}
