import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ProjectFinanceTab } from '../components/ProjectFinanceTab';
import { ProjectGanttTab } from '../components/ProjectGanttTab';
import { ProjectAuditTab } from '../components/ProjectAuditTab';
import { ProjectCommissionsTab } from '../components/ProjectCommissionsTab';
import { LifecycleStepper } from '../components/LifecycleStepper';
import { SecurityConfirmModal } from '../components/SecurityConfirmModal';
import { ProjectHeaderCard, ProjectKpisGrid } from '../components/projectDetail/ProjectHeaderCard';
import { ProjectActivationCard } from '../components/projectDetail/ProjectActivationCard';
import { ProjectTabsBar, type ProjectDetailTab } from '../components/projectDetail/ProjectTabsBar';
import { ProjectTasksTab } from '../components/projectDetail/ProjectTasksTab';
import { ProjectMaterialsTab } from '../components/projectDetail/ProjectMaterialsTab';
import { ProjectConfigTab } from '../components/projectDetail/ProjectConfigTab';
import type { ProjectTeamMember } from '../components/projectDetail/types';
import type { ProjectDetail, ProjectStatus, Supplier } from '../types';

export function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isPrivileged } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [team, setTeam] = useState<ProjectTeamMember[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<ProjectDetailTab>('tasks');

  const [secAction, setSecAction] = useState<
    null | 'delete_project' | 'lock_project' | 'unlock_project' | 'reopen_activation'
  >(null);
  const [secLoading, setSecLoading] = useState(false);
  const [secError, setSecError] = useState('');
  const [syncingDolibarr, setSyncingDolibarr] = useState(false);

  const loadProject = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.get<ProjectDetail>(`/api/projects/${id}`);
      setProject(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando proyecto');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  useEffect(() => {
    const loadAux = async () => {
      try {
        const [supRes, teamRes] = await Promise.all([
          api.get<Supplier[]>('/api/suppliers'),
          isPrivileged
            ? api.get<ProjectTeamMember[]>('/api/opportunities/owners')
            : Promise.resolve([]),
        ]);
        setSuppliers(supRes);
        setTeam(teamRes);
      } catch {
        // Opcional
      }
    };
    loadAux();
  }, [isPrivileged]);

  const handleStatusChange = async (status: ProjectStatus) => {
    if (!project) return;
    try {
      await api.patch(`/api/projects/${project.id}`, { status });
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cambiando estado');
    }
  };

  const handleSyncDolibarr = async () => {
    if (!project) return;
    setSyncingDolibarr(true);
    setError('');
    try {
      await api.post(`/api/dolibarr/projects/${project.id}/push`, {});
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error enviando proyecto a Dolibarr');
    } finally {
      setSyncingDolibarr(false);
    }
  };

  const handleSecurityConfirm = async ({
    currentPassword,
    justification,
  }: {
    currentPassword: string;
    justification: string;
  }) => {
    if (!project || !secAction) return;
    setSecLoading(true);
    setSecError('');
    try {
      if (secAction === 'delete_project') {
        await api.delete(`/api/projects/${project.id}`, { currentPassword, justification });
        setSecAction(null);
        navigate('/projects');
        return;
      }
      if (secAction === 'lock_project' || secAction === 'unlock_project') {
        await api.put(`/api/projects/${project.id}/lock`, {
          locked: secAction === 'lock_project',
          currentPassword,
          justification,
        });
      } else if (secAction === 'reopen_activation') {
        await api.put(`/api/projects/${project.id}/activation`, {
          action: 'reopen',
          currentPassword,
          justification,
        });
      }
      setSecAction(null);
      await loadProject();
    } catch (err) {
      setSecError(err instanceof Error ? err.message : 'No se pudo completar la operación');
    } finally {
      setSecLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Cargando proyecto...
      </div>
    );
  }

  if (!project) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error || 'Proyecto no encontrado.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ProjectHeaderCard
        project={project}
        isAdmin={isAdmin}
        isPrivileged={isPrivileged}
        syncingDolibarr={syncingDolibarr}
        onStatusChange={handleStatusChange}
        onSyncDolibarr={handleSyncDolibarr}
        onRequestLockToggle={(lock) => {
          setSecError('');
          setSecAction(lock ? 'lock_project' : 'unlock_project');
        }}
        onRequestDelete={() => {
          setSecError('');
          setSecAction('delete_project');
        }}
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {isPrivileged && (
        <ProjectActivationCard
          project={project}
          onReload={loadProject}
          onError={setError}
          onRequestReopenActivation={() => {
            setSecError('');
            setSecAction('reopen_activation');
          }}
        />
      )}

      {isPrivileged && (
        <LifecycleStepper
          currentStep={project.status === 'ENTREGADO' || project.status === 'EN_GARANTIA' ? 5 : 4}
          nextActionLabel={
            project.status === 'ENTREGADO' || project.status === 'EN_GARANTIA'
              ? 'Ir a Contabilidad y Abonos'
              : 'Ver Cronograma Gantt'
          }
          nextActionHint={
            project.status === 'ENTREGADO' || project.status === 'EN_GARANTIA'
              ? 'Revisá facturas, impuestos, abonos y rentabilidad final del proyecto.'
              : 'Planificá fechas, dependencias y seguimiento de tareas en el Gantt.'
          }
          onNextAction={() =>
            setActiveTab(
              project.status === 'ENTREGADO' || project.status === 'EN_GARANTIA'
                ? 'finance'
                : 'gantt',
            )
          }
        />
      )}

      <ProjectKpisGrid project={project} isPrivileged={isPrivileged} />

      <ProjectTabsBar
        project={project}
        activeTab={activeTab}
        isPrivileged={isPrivileged}
        onSelectTab={setActiveTab}
      />

      {activeTab === 'tasks' && (
        <ProjectTasksTab
          project={project}
          team={team}
          isPrivileged={isPrivileged}
          onReload={loadProject}
          onError={setError}
        />
      )}

      {activeTab === 'gantt' && (
        <ProjectGanttTab
          project={project}
          team={team}
          isPrivileged={isPrivileged}
          onReload={loadProject}
        />
      )}

      {activeTab === 'materials' && (
        <ProjectMaterialsTab
          project={project}
          suppliers={suppliers}
          isPrivileged={isPrivileged}
          onReload={loadProject}
          onError={setError}
        />
      )}

      {activeTab === 'finance' && isPrivileged && (
        <ProjectFinanceTab
          projectId={project.id}
          suppliers={suppliers}
          onRatesUpdated={loadProject}
        />
      )}

      {activeTab === 'commissions' && isPrivileged && (
        <ProjectCommissionsTab projectId={project.id} projectCurrency={project.currency} />
      )}

      {activeTab === 'audit' && isPrivileged && <ProjectAuditTab projectId={project.id} />}

      {activeTab === 'config' && isPrivileged && (
        <ProjectConfigTab
          project={project}
          team={team}
          isPrivileged={isPrivileged}
          onReload={loadProject}
          onError={setError}
        />
      )}

      <SecurityConfirmModal
        open={Boolean(secAction)}
        title={
          secAction === 'delete_project'
            ? `Enviar ${project.code} a Papelera`
            : secAction === 'lock_project'
              ? `Bloquear ${project.code}`
              : secAction === 'unlock_project'
                ? `Desbloquear ${project.code}`
                : `Reabrir Activación de ${project.code}`
        }
        description={
          secAction === 'delete_project'
            ? 'El proyecto se enviará a papelera (restaurable por un Administrador) y dejará de figurar en los tableros.'
            : secAction === 'lock_project'
              ? 'Al bloquear el proyecto se congela toda edición de tareas, materiales, facturas y gastos.'
              : 'Esta acción requiere justificación y contraseña actual y quedará registrada en Auditoría.'
        }
        confirmLabel={
          secAction === 'delete_project'
            ? 'Enviar a papelera'
            : secAction === 'lock_project'
              ? 'Bloquear proyecto'
              : secAction === 'unlock_project'
                ? 'Desbloquear'
                : 'Reabrir'
        }
        variant={secAction === 'delete_project' ? 'danger' : 'primary'}
        loading={secLoading}
        error={secError}
        onCancel={() => setSecAction(null)}
        onConfirm={handleSecurityConfirm}
      />
    </div>
  );
}
