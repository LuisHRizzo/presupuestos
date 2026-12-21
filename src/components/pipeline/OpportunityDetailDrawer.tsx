import { Link } from 'react-router-dom';
import { FolderKanban, Plus, Trash2, X } from 'lucide-react';
import { QUOTE_STATUS_META, formatDate, formatMoney } from '../../lib/format';
import { LifecycleStepper } from '../LifecycleStepper';
import { PreventaSection } from '../PreventaSection';
import type { Opportunity } from '../../types';
import type { PipelineOwner } from './types';
import { OpportunityDetailForm } from './OpportunityDetailForm';
import { OpportunityActivitiesSection } from './OpportunityActivitiesSection';

interface OpportunityDetailDrawerProps {
  opp: Opportunity | null;
  loading: boolean;
  isPrivileged: boolean;
  owners: PipelineOwner[];
  onClose: () => void;
  onDelete: (opp: Opportunity) => Promise<void>;
  onRefreshDetail: (id: number) => Promise<void>;
  onRefreshAll: (id: number) => Promise<void>;
  onLaunchProject: () => void;
  onError: (msg: string) => void;
}

export function OpportunityDetailDrawer({
  opp,
  loading,
  isPrivileged,
  owners,
  onClose,
  onDelete,
  onRefreshDetail,
  onRefreshAll,
  onLaunchProject,
  onError,
}: OpportunityDetailDrawerProps) {
  if (!opp && !loading) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {opp?.client.nombre || 'Cargando...'}
            </div>
            <h2 className="text-lg font-bold text-[#112240]">
              {opp?.title || 'Detalle de Oportunidad'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {opp && (
              <button
                type="button"
                onClick={() => onDelete(opp)}
                title="Eliminar oportunidad"
                className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {loading || !opp ? (
          <div className="p-8 text-center text-sm text-slate-500">Cargando detalle...</div>
        ) : (
          <div className="flex-1 space-y-6 overflow-y-auto p-6">
            {(() => {
              const hasQuotes = (opp.quotes?.length ?? 0) > 0;
              const hasApproved = (opp.quotes || []).some((q) => q.status === 'APPROVED');
              const hasProj = (opp.projects?.length ?? 0) > 0;
              const step: 1 | 2 | 3 | 4 | 5 = hasProj
                ? 4
                : opp.stage === 'GANADA'
                  ? 3
                  : hasQuotes || opp.stage === 'COTIZACION' || opp.stage === 'NEGOCIACION'
                    ? 2
                    : 1;
              const nextLabel = hasProj
                ? 'Ir al Proyecto'
                : opp.stage === 'GANADA'
                  ? 'Lanzar Proyecto'
                  : hasApproved
                    ? 'Marcar Ganada'
                    : 'Armar Presupuesto';
              const nextHint = hasProj
                ? 'El proyecto ya está en marcha.'
                : opp.stage === 'GANADA'
                  ? 'Creá el proyecto con su cronograma Gantt y materiales en 3 pasos.'
                  : 'Creá o enviá una cotización vinculada a esta oportunidad.';
              return (
                <LifecycleStepper
                  currentStep={step}
                  nextActionLabel={nextLabel}
                  nextActionHint={nextHint}
                  nextActionTo={
                    hasProj
                      ? `/projects/${opp.projects![0].id}`
                      : opp.stage !== 'GANADA' && !hasApproved
                        ? `/quotes/new?opportunityId=${opp.id}&clientId=${opp.clientId}&projectName=${encodeURIComponent(opp.title)}`
                        : undefined
                  }
                  onNextAction={
                    !hasProj && opp.stage === 'GANADA' && isPrivileged ? onLaunchProject : undefined
                  }
                />
              );
            })()}

            <OpportunityDetailForm
              opp={opp}
              isPrivileged={isPrivileged}
              owners={owners}
              onSaved={() => onRefreshAll(opp.id)}
              onError={onError}
            />

            <PreventaSection
              opportunityId={opp.id}
              preventa={opp.preventa}
              onUpdated={() => onRefreshDetail(opp.id)}
            />

            {opp.stage === 'GANADA' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                    Ejecución de Proyecto
                  </div>
                  <div className="text-xs text-emerald-700">
                    {opp.projects && opp.projects.length > 0
                      ? `Proyecto creado: ${opp.projects[0].code} — ${opp.projects[0].name}`
                      : 'Convertí esta oportunidad ganada en un proyecto con fases, tareas y materiales.'}
                  </div>
                </div>
                {opp.projects && opp.projects.length > 0 ? (
                  <Link
                    to={`/projects/${opp.projects[0].id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <FolderKanban className="h-3.5 w-3.5" />
                    Ir al Proyecto
                  </Link>
                ) : (
                  isPrivileged && (
                    <button
                      type="button"
                      onClick={onLaunchProject}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <FolderKanban className="h-3.5 w-3.5" />
                      Lanzar Proyecto (Wizard)
                    </button>
                  )
                )}
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#112240]">
                  Presupuestos vinculados ({opp.quotes?.length ?? 0})
                </h3>
                <Link
                  to={`/quotes/new?opportunityId=${opp.id}&clientId=${opp.clientId}&projectName=${encodeURIComponent(opp.title)}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nuevo Presupuesto
                </Link>
              </div>

              {(opp.quotes || []).length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                  Todavía no hay presupuestos asociados a esta oportunidad.
                </div>
              ) : (
                <div className="space-y-2">
                  {(opp.quotes || []).map((qt) => {
                    const statusMeta = QUOTE_STATUS_META[qt.status];
                    return (
                      <Link
                        key={qt.id}
                        to={`/quotes/${qt.id}`}
                        className="flex items-center justify-between rounded-lg border border-slate-200 p-3 transition hover:border-[#29A8DC] hover:bg-slate-50"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#112240]">
                              {qt.numero} (v{qt.version})
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500">
                            {qt.projectName || 'Sin título'} · Vence: {formatDate(qt.validUntil)}
                          </div>
                        </div>
                        <div className="text-right text-sm font-bold text-[#112240]">
                          {formatMoney(qt.total, qt.currency)}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <OpportunityActivitiesSection
              opp={opp}
              onRefresh={() => onRefreshAll(opp.id)}
              onError={onError}
            />
          </div>
        )}
      </div>
    </div>
  );
}
