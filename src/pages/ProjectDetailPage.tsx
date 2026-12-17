import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarRange,
  CheckCircle2,
  Clock,
  FileText,
  Flag,
  Landmark,
  Layers,
  Lock,
  Package,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Unlock,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  MATERIAL_STATUS_META,
  PROJECT_STATUS_META,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  formatDate,
  formatMoney,
} from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { ProjectFinanceTab } from '../components/ProjectFinanceTab';
import { ProjectGanttTab } from '../components/ProjectGanttTab';
import { ProjectAuditTab } from '../components/ProjectAuditTab';
import { LifecycleStepper } from '../components/LifecycleStepper';
import { SecurityConfirmModal } from '../components/SecurityConfirmModal';
import type {
  MaterialStatus,
  ProjectDetail,
  ProjectStatus,
  ProjectTask,
  Role,
  Supplier,
  TaskPriority,
  TaskStatus,
} from '../types';

interface TeamMember {
  id: number;
  nombre: string;
  email: string;
  role: Role;
}

export function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isPrivileged } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'tasks' | 'gantt' | 'materials' | 'finance' | 'audit' | 'config'>('tasks');

  // Form Nueva Fase
  const [newPhaseName, setNewPhaseName] = useState('');
  const [newPhaseMilestone, setNewPhaseMilestone] = useState(false);

  // Form Nueva Tarea
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPhaseId, setTaskPhaseId] = useState<number | ''>('');
  const [taskAssigneeId, setTaskAssigneeId] = useState<number | ''>('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('MEDIA');
  const [taskStart, setTaskStart] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [taskHours, setTaskHours] = useState('4');

  // Expandir tarea para ver / cargar horas
  const [expandedTaskId, setExpandedTaskId] = useState<number | null>(null);
  const [logHours, setLogHours] = useState('2');
  const [logNotes, setLogNotes] = useState('');

  // Form Nuevo Material
  const [matDesc, setMatDesc] = useState('');
  const [matCode, setMatCode] = useState('');
  const [matQty, setMatQty] = useState('1');
  const [matSupplierId, setMatSupplierId] = useState<number | ''>('');

  // Form Config / Alcance
  const [cfgName, setCfgName] = useState('');
  const [cfgDesc, setCfgDesc] = useState('');
  const [cfgPmId, setCfgPmId] = useState<number | ''>('');
  const [cfgEstHours, setCfgEstHours] = useState('0');
  const [cfgIibb, setCfgIibb] = useState('3.5');
  const [cfgStart, setCfgStart] = useState('');
  const [cfgTargetEnd, setCfgTargetEnd] = useState('');
  const [cfgScope, setCfgScope] = useState('');
  const [cfgOutOfScope, setCfgOutOfScope] = useState('');
  const [savingCfg, setSavingCfg] = useState(false);

  // Gobierno Nexus: Activación, Bloqueo y Soft-Delete
  const [docsVerified, setDocsVerified] = useState(false);
  const [commVerified, setCommVerified] = useState(false);
  const [handoffVerified, setHandoffVerified] = useState(false);
  const [savingActivation, setSavingActivation] = useState(false);
  const [secAction, setSecAction] = useState<
    null | 'delete_project' | 'lock_project' | 'unlock_project' | 'reopen_activation'
  >(null);
  const [secLoading, setSecLoading] = useState(false);
  const [secError, setSecError] = useState('');

  const loadProject = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.get<ProjectDetail>(`/api/projects/${id}`);
      setProject(data);
      setCfgName(data.name);
      setCfgDesc(data.description || '');
      setCfgPmId(data.pmId);
      setCfgEstHours(String(data.estimatedHours ?? 0));
      setCfgIibb(String(data.iibbRatePct ?? 3.5));
      setCfgStart(data.startDate ? data.startDate.slice(0, 10) : '');
      setCfgTargetEnd(data.targetEndDate ? data.targetEndDate.slice(0, 10) : '');
      setCfgScope(data.scope || '');
      setCfgOutOfScope(data.outOfScope || '');
      setDocsVerified(Boolean(data.activationDocsVerified));
      setCommVerified(Boolean(data.activationCommercialVerified));
      setHandoffVerified(Boolean(data.activationHandoffVerified));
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
          isPrivileged ? api.get<TeamMember[]>('/api/opportunities/owners') : Promise.resolve([]),
        ]);
        setSuppliers(supRes);
        setTeam(teamRes);
      } catch {
        // Opcional
      }
    };
    loadAux();
  }, [isPrivileged]);

  const tasksByPhase = useMemo(() => {
    if (!project) return { groups: [], unphased: [] as ProjectTask[] };
    const groups = project.phases.map((ph) => ({
      phase: ph,
      tasks: project.tasks.filter((t) => t.phaseId === ph.id),
    }));
    const unphased = project.tasks.filter((t) => !t.phaseId);
    return { groups, unphased };
  }, [project]);

  const handleStatusChange = async (status: ProjectStatus) => {
    if (!project) return;
    try {
      await api.patch(`/api/projects/${project.id}`, { status });
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cambiando estado');
    }
  };

  const handleAddPhase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !newPhaseName.trim()) return;
    try {
      await api.post(`/api/projects/${project.id}/phases`, {
        name: newPhaseName.trim(),
        order: project.phases.length + 1,
        isMilestone: newPhaseMilestone,
      });
      setNewPhaseName('');
      setNewPhaseMilestone(false);
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando fase');
    }
  };

  const handleDeletePhase = async (phaseId: number) => {
    if (!window.confirm('¿Eliminar esta fase? Las tareas quedarán sin fase asignada.')) return;
    try {
      await api.delete(`/api/phases/${phaseId}`);
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando fase');
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !taskTitle.trim()) return;
    try {
      await api.post(`/api/projects/${project.id}/tasks`, {
        title: taskTitle.trim(),
        phaseId: taskPhaseId || null,
        assigneeId: taskAssigneeId || null,
        priority: taskPriority,
        startDate: taskStart || null,
        dueDate: taskDue || null,
        estimatedHours: Number(taskHours) || 0,
      });
      setTaskTitle('');
      setTaskStart('');
      setTaskDue('');
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando tarea');
    }
  };

  const handleUpdateTask = async (taskId: number, patch: Record<string, unknown>) => {
    try {
      await api.patch(`/api/tasks/${taskId}`, patch);
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando tarea');
    }
  };

  const handleDeleteTask = async (taskId: number) => {
    if (!window.confirm('¿Eliminar esta tarea?')) return;
    try {
      await api.delete(`/api/tasks/${taskId}`);
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando tarea');
    }
  };

  const handleLogTime = async (e: React.FormEvent, taskId: number) => {
    e.preventDefault();
    try {
      await api.post(`/api/tasks/${taskId}/time-logs`, {
        hours: Number(logHours),
        notes: logNotes.trim() || null,
      });
      setLogHours('2');
      setLogNotes('');
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando horas');
    }
  };

  const handleDeleteTimeLog = async (logId: number) => {
    try {
      await api.delete(`/api/time-logs/${logId}`);
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando registro de horas');
    }
  };

  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !matDesc.trim()) return;
    try {
      await api.post(`/api/projects/${project.id}/materials`, {
        codigo: matCode.trim() || null,
        descripcion: matDesc.trim(),
        cantidad: Number(matQty) || 1,
        supplierId: matSupplierId || null,
      });
      setMatDesc('');
      setMatCode('');
      setMatQty('1');
      setMatSupplierId('');
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error agregando material');
    }
  };

  const handleMaterialPatch = async (materialId: number, patch: Record<string, unknown>) => {
    try {
      await api.patch(`/api/materials/${materialId}`, patch);
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando material');
    }
  };

  const handleDeleteMaterial = async (materialId: number) => {
    try {
      await api.delete(`/api/materials/${materialId}`);
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando material');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSavingCfg(true);
    try {
      await api.patch(`/api/projects/${project.id}`, {
        name: cfgName.trim(),
        description: cfgDesc.trim() || null,
        pmId: cfgPmId || undefined,
        estimatedHours: Number(cfgEstHours) || 0,
        iibbRatePct: Number(cfgIibb) || 0,
        startDate: cfgStart || null,
        targetEndDate: cfgTargetEnd || null,
        scope: cfgScope.trim() || null,
        outOfScope: cfgOutOfScope.trim() || null,
      });
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando configuración');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleDeleteProject = () => {
    setSecError('');
    setSecAction('delete_project');
  };

  const handleActivationSubmit = async (action: 'save' | 'complete') => {
    if (!project) return;
    setSavingActivation(true);
    setError('');
    try {
      await api.put(`/api/projects/${project.id}/activation`, {
        action,
        activationDocsVerified: docsVerified,
        activationCommercialVerified: commVerified,
        activationHandoffVerified: handoffVerified,
      });
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando activación');
    } finally {
      setSavingActivation(false);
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

  const statusMeta = PROJECT_STATUS_META[project.status];

  const renderTaskRow = (t: ProjectTask) => {
    const isExpanded = expandedTaskId === t.id;
    const prioMeta = TASK_PRIORITY_META[t.priority];

    return (
      <div key={t.id} className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setExpandedTaskId(isExpanded ? null : t.id)}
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
              <span>Resp: {t.assignee?.nombre || 'Sin asignar'}</span>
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
              onChange={(e) => handleUpdateTask(t.id, { status: e.target.value as TaskStatus })}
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
                handleUpdateTask(t.id, { progressPct: Math.min(100, Math.max(0, Number(e.target.value))) })
              }
              title="Porcentaje de avance"
              className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-center text-xs"
            />

            <button
              type="button"
              onClick={() => setExpandedTaskId(isExpanded ? null : t.id)}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Horas ({t.timeLogs?.length ?? 0})
            </button>

            {isPrivileged && (
              <button
                type="button"
                onClick={() => handleDeleteTask(t.id)}
                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {isExpanded && (
          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
            <form
              onSubmit={(e) => handleLogTime(e, t.id)}
              className="flex flex-wrap items-center gap-2"
            >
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
                      onClick={() => handleDeleteTimeLog(lg.id)}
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
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Link
            to="/projects"
            className="mt-1 rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#29A8DC]">{project.code}</span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-bold text-[#112240]">{project.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span>Cliente: {project.client.nombre}</span>
              <span>PM: {project.pm.nombre}</span>
              {project.quote && (
                <Link
                  to={`/quotes/${project.quote.id}`}
                  className="inline-flex items-center gap-1 text-[#29A8DC] hover:underline"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {project.quote.numero}
                </Link>
              )}
              {project.opportunity && (
                <Link
                  to={`/pipeline?open=${project.opportunity.id}`}
                  className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  {project.opportunity.title}
                </Link>
              )}
            </div>
          </div>
        </div>

        {isPrivileged && (
          <div className="flex items-center gap-2">
            <select
              disabled={Boolean(project.isLocked)}
              value={project.status}
              onChange={(e) => handleStatusChange(e.target.value as ProjectStatus)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-[#112240] disabled:bg-slate-100"
            >
              {Object.entries(PROJECT_STATUS_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setSecError('');
                  setSecAction(project.isLocked ? 'unlock_project' : 'lock_project');
                }}
                title={project.isLocked ? 'Desbloquear proyecto' : 'Bloqueo administrativo'}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold ${
                  project.isLocked
                    ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {project.isLocked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                {project.isLocked ? 'Desbloquear' : 'Bloquear'}
              </button>
            )}
            {!project.isLocked && (
              <button
                type="button"
                onClick={handleDeleteProject}
                title="Enviar proyecto a papelera"
                className="rounded-lg border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {project.isLocked && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-amber-700" />
            <span>
              <strong>Proyecto bloqueado administrativamente (solo lectura).</strong>{' '}
              {project.lockReason ? `Motivo: ${project.lockReason}` : ''}
            </span>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setSecError('');
                setSecAction('unlock_project');
              }}
              className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
            >
              Desbloquear
            </button>
          )}
        </div>
      )}

      {isPrivileged && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={`h-4 w-4 ${
                  project.activationCompleted ? 'text-emerald-600' : 'text-amber-500'
                }`}
              />
              <span className="text-sm font-bold text-[#112240]">
                Checklist de Activación ("Listo para Obra")
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  project.activationCompleted
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {project.activationCompleted
                  ? 'Aprobado para Obra'
                  : project.saleMode === 'VENTA_RAPIDA'
                    ? 'Opcional (Venta Rápida)'
                    : 'Requerido antes de En Obra'}
              </span>
            </div>

            {project.activationCompleted ? (
              !project.isLocked && (
                <button
                  type="button"
                  onClick={() => {
                    setSecError('');
                    setSecAction('reopen_activation');
                  }}
                  className="text-xs font-semibold text-amber-700 hover:underline"
                >
                  Reabrir activación
                </button>
              )
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingActivation || Boolean(project.isLocked)}
                  onClick={() => handleActivationSubmit('save')}
                  className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Guardar
                </button>
                <button
                  type="button"
                  disabled={
                    savingActivation ||
                    Boolean(project.isLocked) ||
                    !docsVerified ||
                    !commVerified ||
                    !handoffVerified
                  }
                  onClick={() => handleActivationSubmit('complete')}
                  className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                >
                  Completar Activación
                </button>
              </div>
            )}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                disabled={Boolean(project.activationCompleted) || Boolean(project.isLocked)}
                checked={docsVerified}
                onChange={(e) => setDocsVerified(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Documentación y OC verificadas
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                disabled={Boolean(project.activationCompleted) || Boolean(project.isLocked)}
                checked={commVerified}
                onChange={(e) => setCommVerified(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Condición comercial confirmada
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                disabled={Boolean(project.activationCompleted) || Boolean(project.isLocked)}
                checked={handoffVerified}
                onChange={(e) => setHandoffVerified(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Traspaso a equipo de obra confirmado
            </label>
          </div>
        </div>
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
              project.status === 'ENTREGADO' || project.status === 'EN_GARANTIA' ? 'finance' : 'gantt',
            )
          }
        />
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Avance General</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1 text-xl font-bold text-[#112240]">
            {project.metrics.progressPct}%
          </div>
          <div className="text-xs text-slate-400">
            {project.metrics.tasksCompleted} de {project.metrics.tasksTotal} tareas completadas
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Horas Reales vs. Estimadas</span>
            <Clock className="h-4 w-4 text-[#29A8DC]" />
          </div>
          <div className="mt-1 text-xl font-bold text-[#112240]">
            {project.metrics.loggedHours}h / {project.estimatedHours}h
          </div>
          <div className="text-xs text-slate-400">
            {project.estimatedHours > 0
              ? `${Math.round((project.metrics.loggedHours / project.estimatedHours) * 100)}% consumido`
              : 'Sin estimación'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Materiales / Acopio</span>
            <Package className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-1 text-xl font-bold text-[#112240]">
            {project.metrics.materialsReady} / {project.metrics.materialsTotal}
          </div>
          <div className="text-xs text-slate-400">En obra o entregados</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Presupuesto Vendido</span>
            <TrendingUp className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1 text-xl font-bold text-[#112240]">
            {isPrivileged ? formatMoney(project.budgetAmount, project.currency) : 'Reservado'}
          </div>
          <div className="text-xs text-slate-400">
            Entrega est.: {formatDate(project.targetEndDate)}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('tasks')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'tasks'
              ? 'border-[#29A8DC] text-[#112240]'
              : 'border-transparent text-slate-500 hover:text-[#112240]'
          }`}
        >
          <Layers className="h-4 w-4" />
          Fases y Tareas ({project.tasks.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('gantt')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'gantt'
              ? 'border-[#29A8DC] text-[#112240]'
              : 'border-transparent text-slate-500 hover:text-[#112240]'
          }`}
        >
          <CalendarRange className="h-4 w-4" />
          Gantt
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('materials')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'materials'
              ? 'border-[#29A8DC] text-[#112240]'
              : 'border-transparent text-slate-500 hover:text-[#112240]'
          }`}
        >
          <Package className="h-4 w-4" />
          Materiales ({project.materials.length})
        </button>
        {isPrivileged && (
          <button
            type="button"
            onClick={() => setActiveTab('finance')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'finance'
                ? 'border-[#29A8DC] text-[#112240]'
                : 'border-transparent text-slate-500 hover:text-[#112240]'
            }`}
          >
            <Landmark className="h-4 w-4" />
            Contabilidad y Abonos
          </button>
        )}
        {isPrivileged && (
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === 'audit'
                ? 'border-[#29A8DC] text-[#112240]'
                : 'border-transparent text-slate-500 hover:text-[#112240]'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            Historial
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab('config')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'config'
              ? 'border-[#29A8DC] text-[#112240]'
              : 'border-transparent text-slate-500 hover:text-[#112240]'
          }`}
        >
          <Settings className="h-4 w-4" />
          Alcance y Configuración
        </button>
      </div>

      {/* Tab 1: Fases y Tareas */}
      {activeTab === 'tasks' && (
        <div className="space-y-6">
          {isPrivileged && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <form
                onSubmit={handleAddPhase}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3"
              >
                <input
                  required
                  type="text"
                  value={newPhaseName}
                  onChange={(e) => setNewPhaseName(e.target.value)}
                  placeholder="Nueva fase (ej: 6. Pruebas finales)..."
                  className="min-w-[180px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
                <label className="flex items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={newPhaseMilestone}
                    onChange={(e) => setNewPhaseMilestone(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Hito
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#112240] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1a3461]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Fase
                </button>
              </form>

              <form
                onSubmit={handleAddTask}
                className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-6"
              >
                <input
                  required
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Nueva tarea..."
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm sm:col-span-3"
                />
                <select
                  value={taskPhaseId}
                  onChange={(e) => setTaskPhaseId(e.target.value ? Number(e.target.value) : '')}
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs sm:col-span-3"
                >
                  <option value="">Sin fase</option>
                  {project.phases.map((ph) => (
                    <option key={ph.id} value={ph.id}>
                      {ph.name}
                    </option>
                  ))}
                </select>
                <select
                  value={taskAssigneeId}
                  onChange={(e) => setTaskAssigneeId(e.target.value ? Number(e.target.value) : '')}
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs sm:col-span-2"
                >
                  <option value="">Sin asignar</option>
                  {team.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nombre}
                    </option>
                  ))}
                </select>
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                >
                  {Object.entries(TASK_PRIORITY_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  title="Fecha límite"
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={taskHours}
                  onChange={(e) => setTaskHours(e.target.value)}
                  title="Horas estimadas"
                  placeholder="Hs"
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tarea
                </button>
              </form>
            </div>
          )}

          {tasksByPhase.groups.map(({ phase, tasks }) => (
            <div
              key={phase.id}
              className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[#112240]">{phase.name}</h3>
                  {phase.isMilestone && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                      <Flag className="h-3 w-3" />
                      Hito
                    </span>
                  )}
                  <span className="text-xs text-slate-400">({tasks.length})</span>
                </div>
                {isPrivileged && (
                  <button
                    type="button"
                    onClick={() => handleDeletePhase(phase.id)}
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {tasks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-white/60 py-4 text-center text-xs text-slate-400">
                  Sin tareas en esta fase.
                </div>
              ) : (
                <div className="space-y-2">{tasks.map(renderTaskRow)}</div>
              )}
            </div>
          ))}

          {tasksByPhase.unphased.length > 0 && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <h3 className="text-sm font-bold text-[#112240]">Tareas sin fase</h3>
              <div className="space-y-2">{tasksByPhase.unphased.map(renderTaskRow)}</div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Gantt */}
      {activeTab === 'gantt' && (
        <ProjectGanttTab
          project={project}
          team={team}
          isPrivileged={isPrivileged}
          onReload={loadProject}
        />
      )}

      {/* Tab 3: Materiales / Acopio */}
      {activeTab === 'materials' && (
        <div className="space-y-4">
          {isPrivileged && (
            <form
              onSubmit={handleAddMaterial}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3"
            >
              <input
                type="text"
                value={matCode}
                onChange={(e) => setMatCode(e.target.value)}
                placeholder="Código"
                className="w-28 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
              <input
                required
                type="text"
                value={matDesc}
                onChange={(e) => setMatDesc(e.target.value)}
                placeholder="Descripción del equipo / material..."
                className="min-w-[220px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
              <input
                type="number"
                min="1"
                value={matQty}
                onChange={(e) => setMatQty(e.target.value)}
                className="w-20 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
              <select
                value={matSupplierId}
                onChange={(e) => setMatSupplierId(e.target.value ? Number(e.target.value) : '')}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              >
                <option value="">Proveedor (opcional)</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </button>
            </form>
          )}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Código</th>
                    <th className="px-4 py-3">Material / Equipo</th>
                    <th className="px-4 py-3 text-center">Cant.</th>
                    <th className="px-4 py-3">Proveedor</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {project.materials.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Sin materiales cargados.
                      </td>
                    </tr>
                  ) : (
                    project.materials.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">
                          {m.codigo || '-'}
                        </td>
                        <td className="px-4 py-3 font-medium text-[#112240]">{m.descripcion}</td>
                        <td className="px-4 py-3 text-center">
                          {m.cantidad} {m.unidad || ''}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {isPrivileged ? (
                            <select
                              value={m.supplierId ?? ''}
                              onChange={(e) =>
                                handleMaterialPatch(m.id, {
                                  supplierId: e.target.value ? Number(e.target.value) : null,
                                })
                              }
                              className="rounded border border-slate-200 px-2 py-1 text-xs"
                            >
                              <option value="">Sin proveedor</option>
                              {suppliers.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.nombre}
                                </option>
                              ))}
                            </select>
                          ) : (
                            m.supplier?.nombre || '-'
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={m.status}
                            onChange={(e) =>
                              handleMaterialPatch(m.id, { status: e.target.value as MaterialStatus })
                            }
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold"
                          >
                            {Object.entries(MATERIAL_STATUS_META).map(([key, meta]) => (
                              <option key={key} value={key}>
                                {meta.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {isPrivileged && (
                            <button
                              type="button"
                              onClick={() => handleDeleteMaterial(m.id)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Contabilidad y Abonos */}
      {activeTab === 'finance' && isPrivileged && (
        <ProjectFinanceTab
          projectId={project.id}
          suppliers={suppliers}
          onRatesUpdated={loadProject}
        />
      )}

      {/* Tab 4: Historial de Auditoría */}
      {activeTab === 'audit' && isPrivileged && <ProjectAuditTab projectId={project.id} />}

      {/* Tab 5: Alcance y Configuración */}
      {activeTab === 'config' && (
        <form
          onSubmit={handleSaveConfig}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Nombre del Proyecto
              </label>
              <input
                type="text"
                required
                disabled={!isPrivileged}
                value={cfgName}
                onChange={(e) => setCfgName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Project Manager
              </label>
              <select
                disabled={!isPrivileged}
                value={cfgPmId}
                onChange={(e) => setCfgPmId(e.target.value ? Number(e.target.value) : '')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              >
                {team.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Descripción</label>
            <textarea
              rows={2}
              disabled={!isPrivileged}
              value={cfgDesc}
              onChange={(e) => setCfgDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Horas Estimadas
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                disabled={!isPrivileged}
                value={cfgEstHours}
                onChange={(e) => setCfgEstHours(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Alícuota IIBB (%)
              </label>
              <input
                type="number"
                min="0"
                max="20"
                step="0.1"
                disabled={!isPrivileged}
                value={cfgIibb}
                onChange={(e) => setCfgIibb(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Fecha inicio
              </label>
              <input
                type="date"
                disabled={!isPrivileged}
                value={cfgStart}
                onChange={(e) => setCfgStart(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Entrega estimada
              </label>
              <input
                type="date"
                disabled={!isPrivileged}
                value={cfgTargetEnd}
                onChange={(e) => setCfgTargetEnd(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Alcance incluido
              </label>
              <textarea
                rows={4}
                disabled={!isPrivileged}
                value={cfgScope}
                onChange={(e) => setCfgScope(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Fuera de alcance
              </label>
              <textarea
                rows={4}
                disabled={!isPrivileged}
                value={cfgOutOfScope}
                onChange={(e) => setCfgOutOfScope(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>
          </div>

          {isPrivileged && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingCfg}
                className="rounded-lg bg-[#112240] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a3461] disabled:opacity-50"
              >
                {savingCfg ? 'Guardando...' : 'Guardar configuración'}
              </button>
            </div>
          )}
        </form>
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
