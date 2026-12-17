import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  FolderKanban,
  Play,
  Plus,
  Receipt,
  Repeat,
  TrendingUp,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { PROJECT_STATUS_META, TASK_PRIORITY_META, formatDate, formatMoney } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { NewDealWizardModal } from '../components/wizards/NewDealWizardModal';
import { LaunchProjectWizardModal } from '../components/wizards/LaunchProjectWizardModal';
import { FinanceEntryWizardModal } from '../components/wizards/FinanceEntryWizardModal';
import type {
  FinanceOverviewResponse,
  MyTaskItem,
  OpportunityListResponse,
  ProjectSummary,
  TaskStatus,
} from '../types';

export function HomePage() {
  const { user, isPrivileged, config } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Estado Instalador
  const [myTasks, setMyTasks] = useState<MyTaskItem[]>([]);
  const [timeModalTask, setTimeModalTask] = useState<MyTaskItem | null>(null);
  const [logHours, setLogHours] = useState('2');
  const [logNotes, setLogNotes] = useState('');

  // Estado Admin / PM
  const [oppsData, setOppsData] = useState<OpportunityListResponse | null>(null);
  const [financeData, setFinanceData] = useState<FinanceOverviewResponse | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);

  // Wizards
  const [showDealWizard, setShowDealWizard] = useState(false);
  const [showProjectWizard, setShowProjectWizard] = useState(false);
  const [showFinanceWizard, setShowFinanceWizard] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (!isPrivileged) {
        const tasks = await api.get<MyTaskItem[]>('/api/projects/my-tasks');
        setMyTasks(tasks);
      } else {
        const [opps, fin, projs] = await Promise.all([
          api.get<OpportunityListResponse>('/api/opportunities'),
          api.get<FinanceOverviewResponse>('/api/finance/overview'),
          api.get<ProjectSummary[]>('/api/projects'),
        ]);
        setOppsData(opps);
        setFinanceData(fin);
        setProjects(projs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando resumen del día');
    } finally {
      setLoading(false);
    }
  }, [isPrivileged]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const urgentFollowUps = useMemo(() => {
    if (!oppsData) return [];
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    return oppsData.items.filter(
      (o) =>
        o.stage !== 'GANADA' &&
        o.stage !== 'PERDIDA' &&
        o.nextFollowUpAt &&
        new Date(o.nextFollowUpAt) <= endOfToday,
    );
  }, [oppsData]);

  const activeProjects = useMemo(
    () =>
      projects
        .filter((p) => p.status !== 'ENTREGADO' && p.status !== 'PAUSADO')
        .slice(0, 6),
    [projects],
  );

  const handleTaskStatus = async (taskId: number, status: TaskStatus) => {
    try {
      await api.patch(`/api/tasks/${taskId}`, { status });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando tarea');
    }
  };

  const handleLogHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timeModalTask) return;
    try {
      await api.post(`/api/tasks/${timeModalTask.id}/time-logs`, {
        hours: Number(logHours),
        notes: logNotes.trim() || null,
      });
      setTimeModalTask(null);
      setLogNotes('');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error registrando horas');
    }
  };

  const handleQuickMarkPaid = async (invoiceId: number) => {
    try {
      await api.patch(`/api/invoices/${invoiceId}`, {
        status: 'PAGADA',
        paidAt: new Date().toISOString().slice(0, 10),
      });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando factura');
    }
  };

  // Vista simple para INSTALADOR
  if (!isPrivileged) {
    const pendingTasks = myTasks.filter((t) => t.status !== 'COMPLETADA');
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#112240]">Hola, {user?.nombre}</h1>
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
                        onClick={() => handleTaskStatus(t.id, 'EN_PROGRESO')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#29A8DC] px-4 py-2 text-xs font-semibold text-white"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Iniciar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTaskStatus(t.id, 'COMPLETADA')}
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
                      <Clock className="h-3.5 w-3.5 text-[#29A8DC]" />
                      + Cargar Horas
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {timeModalTask && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <form
              onSubmit={handleLogHours}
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

  // Vista ADMIN / PM
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#112240]">Mi Día · Hola, {user?.nombre}</h1>
        <p className="text-sm text-slate-500">
          ¿Qué querés hacer hoy? Elegí una acción rápida o resolvé los pendientes del día.
        </p>
      </div>

      {/* 4 Acciones Rápidas Guiadas */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => setShowDealWizard(true)}
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-[#29A8DC] hover:shadow-sm"
        >
          <div className="rounded-xl bg-sky-100 p-3 text-[#29A8DC]">
            <Plus className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#112240]">Nuevo Negocio</div>
            <div className="text-xs text-slate-500">Cargar lead en 3 pasos</div>
          </div>
        </button>

        <Link
          to="/quotes/new"
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-[#29A8DC] hover:shadow-sm"
        >
          <div className="rounded-xl bg-indigo-100 p-3 text-indigo-600">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#112240]">Nuevo Presupuesto</div>
            <div className="text-xs text-slate-500">Armar cotización rápida</div>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setShowProjectWizard(true)}
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-emerald-500 hover:shadow-sm"
        >
          <div className="rounded-xl bg-emerald-100 p-3 text-emerald-700">
            <FolderKanban className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#112240]">Lanzar Proyecto</div>
            <div className="text-xs text-slate-500">Obra + Gantt en 3 pasos</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setShowFinanceWizard(true)}
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-amber-500 hover:shadow-sm"
        >
          <div className="rounded-xl bg-amber-100 p-3 text-amber-700">
            <Receipt className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#112240]">Factura / Gasto</div>
            <div className="text-xs text-slate-500">Registrar ingreso o egreso</div>
          </div>
        </button>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Cargando bandeja del día...
        </div>
      ) : (
        <>
          {/* Bandeja Para atender hoy */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Pendientes Comerciales */}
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

            {/* Pendientes Contables & Abonos */}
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
                      onClick={() => handleQuickMarkPaid(inv.id)}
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

          {/* Obras en curso */}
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
      )}

      <NewDealWizardModal
        open={showDealWizard}
        onClose={() => setShowDealWizard(false)}
        onCreated={(id) => navigate(`/pipeline?open=${id}`)}
      />
      <LaunchProjectWizardModal
        open={showProjectWizard}
        onClose={() => setShowProjectWizard(false)}
      />
      <FinanceEntryWizardModal
        open={showFinanceWizard}
        onClose={() => setShowFinanceWizard(false)}
        onSaved={loadDashboard}
        defaultUsdRate={config?.defaultUsdRate ?? 1200}
      />
    </div>
  );
}
