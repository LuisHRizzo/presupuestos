import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Package, Search } from 'lucide-react';
import { api } from '../../lib/api';
import { PROJECT_STATUS_META, formatMoney } from '../../lib/format';
import type { ProjectSummary } from '../../types';

interface ProjectsListTabProps {
  isPrivileged: boolean;
  onError: (msg: string) => void;
}

export function ProjectsListTab({ isPrivileged, onError }: ProjectsListTabProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const loadProjects = useCallback(async () => {
    setLoading(true);
    onError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);
      const qs = params.toString();
      const data = await api.get<ProjectSummary[]>(`/api/projects${qs ? `?${qs}` : ''}`);
      setProjects(data);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error cargando proyectos');
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, onError]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por código, nombre o cliente..."
            className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm focus:border-[#29A8DC] focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-[#29A8DC] focus:outline-none"
        >
          <option value="">Todos los estados</option>
          {Object.entries(PROJECT_STATUS_META).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Cargando proyectos...
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No hay proyectos registrados todavía.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const statusMeta = PROJECT_STATUS_META[p.status];
            return (
              <Link
                key={p.id}
                to={`/projects/${p.id}`}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-[#29A8DC] hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#29A8DC]">{p.code}</span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <h2 className="mt-2 line-clamp-2 text-base font-bold text-[#112240]">{p.name}</h2>
                  <div className="mt-0.5 text-xs font-medium text-slate-500">
                    {p.client.nombre} · PM: {p.pm.nombre}
                  </div>

                  <div className="mt-4">
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-slate-500">
                        Avance ({p.metrics.tasksCompleted}/{p.metrics.tasksTotal} tareas)
                      </span>
                      <span className="font-bold text-[#112240]">{p.metrics.progressPct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#29A8DC] transition-all"
                        style={{ width: `${p.metrics.progressPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {p.metrics.loggedHours}h / {p.estimatedHours}h
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Package className="h-3.5 w-3.5 text-slate-400" />
                    {p.metrics.materialsReady}/{p.metrics.materialsTotal} mat.
                  </span>
                  {isPrivileged && (
                    <span className="font-semibold text-[#112240]">
                      {formatMoney(p.budgetAmount, p.currency)}
                    </span>
                  )}
                </div>
                {isPrivileged &&
                  p.commissions &&
                  p.commissions.some((c) => c.status !== 'PAGADA') && (
                    <div className="mt-2 flex items-center justify-between rounded-lg bg-amber-50/80 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                      <span>Comisión pendiente</span>
                      <span>
                        {formatMoney(
                          p.commissions
                            .filter((c) => c.status !== 'PAGADA')
                            .reduce(
                              (acc, c) => acc + Math.max(0, c.commissionAmount - c.paidAmount),
                              0,
                            ),
                          p.commissions[0]?.currency || p.currency,
                        )}
                      </span>
                    </div>
                  )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
