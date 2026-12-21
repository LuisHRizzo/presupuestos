import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { ResourceLoadResponse } from '../../types';

interface ProjectsResourceLoadTabProps {
  onError: (msg: string) => void;
}

function isTaskActiveOnDay(
  task: { startDate?: string | null; dueDate?: string | null },
  dayMiddayMs: number,
): boolean {
  if (!task.startDate || !task.dueDate) return false;
  const [sy, sm, sd] = task.startDate.slice(0, 10).split('-').map(Number);
  const [ey, em, ed] = task.dueDate.slice(0, 10).split('-').map(Number);
  const ts = Date.UTC(sy, sm - 1, sd, 12, 0, 0);
  const te = Date.UTC(ey, em - 1, ed, 12, 0, 0);
  return dayMiddayMs >= ts && dayMiddayMs <= te;
}

export function ProjectsResourceLoadTab({ onError }: ProjectsResourceLoadTabProps) {
  const [resourceLoad, setResourceLoad] = useState<ResourceLoadResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadWeekOffset, setLoadWeekOffset] = useState(0);

  const loadResourceLoad = useCallback(async () => {
    setLoading(true);
    onError('');
    try {
      const now = new Date();
      const dayOfWeek = now.getDay();
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const startMs =
        Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday) +
        loadWeekOffset * 7 * 24 * 60 * 60 * 1000;
      const endMs = startMs + 20 * 24 * 60 * 60 * 1000;
      const from = new Date(startMs).toISOString().slice(0, 10);
      const to = new Date(endMs).toISOString().slice(0, 10);
      const data = await api.get<ResourceLoadResponse>(
        `/api/projects/resource-load?from=${from}&to=${to}`,
      );
      setResourceLoad(data);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error cargando carga operativa');
    } finally {
      setLoading(false);
    }
  }, [loadWeekOffset, onError]);

  useEffect(() => {
    loadResourceLoad();
  }, [loadResourceLoad]);

  const buildDays = (fromStr: string, toStr: string) => {
    const dayMs = 24 * 60 * 60 * 1000;
    const [fy, fm, fd] = fromStr.split('-').map(Number);
    const [ty, tm, td] = toStr.split('-').map(Number);
    const startMs = Date.UTC(fy, fm - 1, fd, 12, 0, 0);
    const endMs = Date.UTC(ty, tm - 1, td, 12, 0, 0);
    const totalDays = Math.max(1, Math.round((endMs - startMs) / dayMs) + 1);
    return Array.from({ length: totalDays }, (_, i) => startMs + i * dayMs);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="text-xs text-slate-600">
          {resourceLoad
            ? `Ventana: ${formatDate(resourceLoad.from)} al ${formatDate(resourceLoad.to)}`
            : 'Cargando rango...'}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLoadWeekOffset((w) => w - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Ant.
          </button>
          <button
            type="button"
            onClick={() => setLoadWeekOffset(0)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={() => setLoadWeekOffset((w) => w + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Sig.
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {loading || !resourceLoad ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Cargando disponibilidad del equipo...
        </div>
      ) : (
        (() => {
          const days = buildDays(resourceLoad.from, resourceLoad.to);
          return (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="w-52 px-3 py-2 text-left font-bold text-[#112240]">
                      Técnico / PM
                    </th>
                    {days.map((dMs) => {
                      const d = new Date(dMs);
                      const isWknd = d.getUTCDay() === 0 || d.getUTCDay() === 6;
                      return (
                        <th
                          key={dMs}
                          className={`min-w-[36px] border-l border-slate-100 py-2 text-center font-semibold ${
                            isWknd ? 'bg-slate-100 text-slate-400' : 'text-slate-600'
                          }`}
                        >
                          <div className="text-[9px] uppercase">
                            {d.toLocaleDateString('es-AR', {
                              weekday: 'narrow',
                              timeZone: 'UTC',
                            })}
                          </div>
                          <div>{d.getUTCDate()}</div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {resourceLoad.users.map((u) => {
                    const overlapDays = days.filter(
                      (dMs) => u.assignedTasks.filter((t) => isTaskActiveOnDay(t, dMs)).length > 1,
                    ).length;

                    return (
                      <tr key={u.id}>
                        <td className="px-3 py-2.5 align-top">
                          <div className="font-bold text-[#112240]">{u.nombre}</div>
                          <div className="text-[10px] text-slate-400">
                            {u.role} · {u.assignedTasks.length} tareas
                          </div>
                          {overlapDays > 0 && (
                            <span className="mt-1 inline-block rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                              {overlapDays}d sobrecarga
                            </span>
                          )}
                        </td>
                        {days.map((dMs) => {
                          const activeHere = u.assignedTasks.filter((t) =>
                            isTaskActiveOnDay(t, dMs),
                          );
                          const isWknd =
                            new Date(dMs).getUTCDay() === 0 || new Date(dMs).getUTCDay() === 6;
                          return (
                            <td
                              key={dMs}
                              className={`border-l border-slate-100 p-1 align-top ${
                                activeHere.length > 1
                                  ? 'bg-rose-50'
                                  : isWknd
                                    ? 'bg-slate-50/70'
                                    : ''
                              }`}
                            >
                              <div className="space-y-1">
                                {activeHere.map((t) => (
                                  <Link
                                    key={t.id}
                                    to={`/projects/${t.project.id}`}
                                    title={`${t.project.code}: ${t.title}`}
                                    className={`block truncate rounded px-1 py-0.5 text-[9px] font-bold text-white ${
                                      activeHere.length > 1 ? 'bg-rose-600' : 'bg-[#29A8DC]'
                                    }`}
                                  >
                                    {t.project.code.replace('PRY-', '')}
                                  </Link>
                                ))}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })()
      )}
    </div>
  );
}
