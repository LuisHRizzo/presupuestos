import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Repeat, TrendingUp } from 'lucide-react';
import { PROJECT_STATUS_META, formatDate, formatMoney } from '../../lib/format';
import type { FinanceOverviewResponse, Opportunity, ProjectSummary } from '../../types';

interface HomeTodayInboxProps {
  urgentFollowUps: Opportunity[];
  financeData: FinanceOverviewResponse | null;
  activeProjects: ProjectSummary[];
  onQuickMarkPaid: (invoiceId: number) => Promise<void>;
}

export function HomeTodayInbox({
  urgentFollowUps,
  financeData,
  activeProjects,
  onQuickMarkPaid,
}: HomeTodayInboxProps) {
  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#112240]">
              <TrendingUp className="h-4 w-4 text-[#29A8DC]" />
              Seguimientos Comerciales ({urgentFollowUps.length})
            </h2>
            <Link to="/pipeline" className="text-xs font-semibold text-[#29A8DC] hover:underline">
              Ver embudo
            </Link>
          </div>

          <div className="mt-3 space-y-2">
            {urgentFollowUps.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-400">
                Sin seguimientos vencidos para hoy.
              </div>
            ) : (
              urgentFollowUps.slice(0, 5).map((opp) => (
                <Link
                  key={opp.id}
                  to={`/pipeline?open=${opp.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-3 hover:border-[#29A8DC] hover:bg-slate-50"
                >
                  <div>
                    <div className="text-sm font-bold text-[#112240]">{opp.title}</div>
                    <div className="text-xs text-slate-500">
                      {opp.client.nombre} · Seguimiento: {formatDate(opp.nextFollowUpAt)}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#112240]">
              <AlertCircle className="h-4 w-4 text-amber-500" />
              Abonos y Cobros Pendientes
            </h2>
            <Link to="/finance" className="text-xs font-semibold text-[#29A8DC] hover:underline">
              Ir a Contabilidad
            </Link>
          </div>

          <div className="mt-3 space-y-2">
            {(financeData?.dueSubscriptionPeriods || []).slice(0, 3).map((p) => (
              <Link
                key={`sub-${p.id}`}
                to={`/projects/${p.subscription.project.id}`}
                className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/50 p-3 hover:border-[#29A8DC]"
              >
                <div className="flex items-center gap-2">
                  <Repeat className="h-4 w-4 text-amber-600" />
                  <div>
                    <div className="text-xs font-bold text-[#112240]">
                      Facturar abono: {p.subscription.project.code} ({p.periodLabel})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {p.subscription.project.client.nombre}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-bold text-[#112240]">
                  {formatMoney(p.netAmount, p.subscription.currency)}
                </span>
              </Link>
            ))}

            {(financeData?.pendingClientInvoices || []).slice(0, 3).map((inv) => (
              <div
                key={`inv-${inv.id}`}
                className="flex items-center justify-between rounded-xl border border-slate-100 p-3"
              >
                <div>
                  <Link
                    to={`/projects/${inv.project.id}`}
                    className="text-xs font-bold text-[#112240] hover:underline"
                  >
                    Cobrar {inv.number} ({inv.project.code})
                  </Link>
                  <div className="text-[11px] text-slate-500">
                    {inv.project.client.nombre} · {formatMoney(inv.totalAmount, inv.currency)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickMarkPaid(inv.id)}
                  className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  Cobrada
                </button>
              </div>
            ))}

            {(financeData?.dueSubscriptionPeriods.length ?? 0) === 0 &&
              (financeData?.pendingClientInvoices.length ?? 0) === 0 && (
                <div className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-400">
                  Sin abonos ni facturas pendientes por ahora.
                </div>
              )}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#112240]">
            Obras en Curso ({activeProjects.length})
          </h2>
          <Link to="/projects" className="text-xs font-semibold text-[#29A8DC] hover:underline">
            Ver todos los proyectos
          </Link>
        </div>

        {activeProjects.length === 0 ? (
          <div className="mt-3 rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-400">
            No hay proyectos activos todavía.
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {activeProjects.map((p) => {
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
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#29A8DC]"
                      style={{ width: `${p.metrics.progressPct}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
