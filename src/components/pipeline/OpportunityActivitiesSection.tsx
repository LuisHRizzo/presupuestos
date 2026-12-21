import React, { useState } from 'react';
import { Calendar, MessageSquarePlus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { ACTIVITY_TYPE_META, formatDate } from '../../lib/format';
import type { ActivityType, Opportunity } from '../../types';

interface OpportunityActivitiesSectionProps {
  opp: Opportunity;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

export function OpportunityActivitiesSection({
  opp,
  onRefresh,
  onError,
}: OpportunityActivitiesSectionProps) {
  const [actType, setActType] = useState<ActivityType>('LLAMADA');
  const [actSummary, setActSummary] = useState('');
  const [actPending, setActPending] = useState(false);
  const [actDueAt, setActDueAt] = useState('');
  const [actNextFollowUp, setActNextFollowUp] = useState('');
  const [savingActivity, setSavingActivity] = useState(false);

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actSummary.trim()) return;
    setSavingActivity(true);
    try {
      await api.post(`/api/opportunities/${opp.id}/activities`, {
        type: actType,
        summary: actSummary.trim(),
        completed: !actPending,
        dueAt: actPending && actDueAt ? actDueAt : null,
        nextFollowUpAt: actNextFollowUp || undefined,
      });
      setActSummary('');
      setActPending(false);
      setActDueAt('');
      setActNextFollowUp('');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error registrando actividad');
    } finally {
      setSavingActivity(false);
    }
  };

  const handleToggleActivity = async (activityId: number, currentCompleted: boolean) => {
    try {
      await api.patch(`/api/activities/${activityId}`, { completed: !currentCompleted });
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error actualizando actividad');
    }
  };

  const handleDeleteActivity = async (activityId: number) => {
    try {
      await api.delete(`/api/activities/${activityId}`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error eliminando actividad');
    }
  };

  return (
    <div className="space-y-3">
      <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#112240]">
        <MessageSquarePlus className="h-4 w-4 text-[#29A8DC]" />
        Bitácora de Seguimiento
      </h3>

      <form
        onSubmit={handleAddActivity}
        className="space-y-2.5 rounded-xl border border-slate-200 p-3"
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <select
            value={actType}
            onChange={(e) => setActType(e.target.value as ActivityType)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-[#29A8DC] focus:outline-none"
          >
            {Object.entries(ACTIVITY_TYPE_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-2 text-xs text-slate-600 sm:col-span-2">
            <input
              type="checkbox"
              checked={actPending}
              onChange={(e) => setActPending(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#29A8DC]"
            />
            Agendar como tarea pendiente
          </label>
        </div>

        <textarea
          rows={2}
          required
          value={actSummary}
          onChange={(e) => setActSummary(e.target.value)}
          placeholder="Ej: Llamé a compras, pidieron ajustar cantidades de cámaras..."
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {actPending && (
              <label className="flex items-center gap-1 text-xs text-slate-500">
                <Calendar className="h-3.5 w-3.5" />
                Vence:
                <input
                  type="date"
                  value={actDueAt}
                  onChange={(e) => setActDueAt(e.target.value)}
                  className="rounded border border-slate-200 px-2 py-1 text-xs"
                />
              </label>
            )}
            <label className="flex items-center gap-1 text-xs text-slate-500">
              Próx. seguimiento:
              <input
                type="date"
                value={actNextFollowUp}
                onChange={(e) => setActNextFollowUp(e.target.value)}
                className="rounded border border-slate-200 px-2 py-1 text-xs"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={savingActivity}
            className="rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
          >
            {savingActivity ? 'Guardando...' : 'Registrar'}
          </button>
        </div>
      </form>

      <div className="space-y-2">
        {(opp.activities || []).length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
            Sin actividades registradas aún.
          </div>
        ) : (
          (opp.activities || []).map((act) => {
            const meta = ACTIVITY_TYPE_META[act.type];
            return (
              <div
                key={act.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3"
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={act.completed}
                    onChange={() => handleToggleActivity(act.id, act.completed)}
                    title={act.completed ? 'Marcar pendiente' : 'Marcar completada'}
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-[#29A8DC]"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {act.user?.nombre || 'Usuario'} · {formatDate(act.createdAt)}
                      </span>
                      {!act.completed && act.dueAt && (
                        <span className="text-[11px] font-medium text-amber-600">
                          Vence: {formatDate(act.dueAt)}
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-1 text-sm ${
                        act.completed ? 'text-slate-700' : 'font-medium text-[#112240]'
                      }`}
                    >
                      {act.summary}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteActivity(act.id)}
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
