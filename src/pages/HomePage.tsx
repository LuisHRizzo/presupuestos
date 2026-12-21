import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileText, FolderKanban, Plus, Receipt } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { NewDealWizardModal } from '../components/wizards/NewDealWizardModal';
import { LaunchProjectWizardModal } from '../components/wizards/LaunchProjectWizardModal';
import { FinanceEntryWizardModal } from '../components/wizards/FinanceEntryWizardModal';
import { InstallerHomeView } from '../components/home/InstallerHomeView';
import { HomeTodayInbox } from '../components/home/HomeTodayInbox';
import { HomeCommissionsCard } from '../components/home/HomeCommissionsCard';
import type {
  CommissionsOverviewResponse,
  FinanceOverviewResponse,
  MyTaskItem,
  OpportunityListResponse,
  ProjectSummary,
  TaskStatus,
} from '../types';

export function HomePage() {
  const { user, isAdmin, isPrivileged, config } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [myTasks, setMyTasks] = useState<MyTaskItem[]>([]);
  const [oppsData, setOppsData] = useState<OpportunityListResponse | null>(null);
  const [financeData, setFinanceData] = useState<FinanceOverviewResponse | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [commissionsData, setCommissionsData] = useState<CommissionsOverviewResponse | null>(null);
  const [syncingCommissions, setSyncingCommissions] = useState(false);

  const [showDealWizard, setShowDealWizard] = useState(false);
  const [showProjectWizard, setShowProjectWizard] = useState(false);
  const [showFinanceWizard, setShowFinanceWizard] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (!isPrivileged) {
        const [tasks, projs] = await Promise.all([
          api.get<MyTaskItem[]>('/api/projects/my-tasks'),
          api.get<ProjectSummary[]>('/api/projects'),
        ]);
        setMyTasks(tasks);
        setProjects(projs);
      } else {
        const [opps, fin, projs, comms] = await Promise.all([
          api.get<OpportunityListResponse>('/api/opportunities'),
          api.get<FinanceOverviewResponse>('/api/finance/overview'),
          api.get<ProjectSummary[]>('/api/projects'),
          api.get<CommissionsOverviewResponse>('/api/commissions'),
        ]);
        setOppsData(opps);
        setFinanceData(fin);
        setProjects(projs);
        setCommissionsData(comms);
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
    () => projects.filter((p) => p.status !== 'ENTREGADO' && p.status !== 'PAUSADO').slice(0, 6),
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

  const handleLogHours = async (taskId: number, hours: number, notes: string | null) => {
    try {
      await api.post(`/api/tasks/${taskId}/time-logs`, { hours, notes });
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

  const handleQuickPayCommission = async (commissionId: number) => {
    try {
      await api.patch(`/api/commissions/${commissionId}`, {
        status: 'PAGADA',
        paidAt: new Date().toISOString().slice(0, 10),
      });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando comisión');
    }
  };

  const handleSyncCommissions = async () => {
    setSyncingCommissions(true);
    try {
      await api.post('/api/commissions/sync', {});
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error sincronizando comisiones');
    } finally {
      setSyncingCommissions(false);
    }
  };

  if (!isPrivileged) {
    return (
      <InstallerHomeView
        userName={user?.nombre}
        loading={loading}
        error={error}
        myTasks={myTasks}
        projects={projects}
        onTaskStatus={handleTaskStatus}
        onLogHours={handleLogHours}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#112240]">Mi Día · Hola, {user?.nombre}</h1>
        <p className="text-sm text-slate-500">
          ¿Qué querés hacer hoy? Elegí una acción rápida o resolvé los pendientes del día.
        </p>
      </div>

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
          <HomeTodayInbox
            urgentFollowUps={urgentFollowUps}
            financeData={financeData}
            activeProjects={activeProjects}
            onQuickMarkPaid={handleQuickMarkPaid}
          />
          <HomeCommissionsCard
            commissionsData={commissionsData}
            isAdmin={isAdmin}
            syncing={syncingCommissions}
            onSync={handleSyncCommissions}
            onQuickPay={handleQuickPayCommission}
          />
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
