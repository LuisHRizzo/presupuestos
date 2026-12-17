import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderKanban,
  Package,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  PROJECT_STATUS_META,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  formatDate,
  formatMoney,
} from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { LaunchProjectWizardModal } from '../components/wizards/LaunchProjectWizardModal';
import type {
  Client,
  MyTaskItem,
  PaginatedResponse,
  ProjectStatus,
  ProjectSummary,
  Quote,
  ResourceLoadResponse,
  Role,
  TaskStatus,
} from '../types';

interface TeamMember {
  id: number;
  nombre: string;
  email: string;
  role: Role;
}

export function ProjectsPage() {
  const navigate = useNavigate();
  const { user, isPrivileged } = useAuth();

  const [tab, setTab] = useState<'projects' | 'tasks' | 'load'>(() =>
    user?.role === 'INSTALADOR' ? 'tasks' : 'projects',
  );

  // Proyectos
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Mis tareas
  const [tasks, setTasks] = useState<MyTaskItem[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [taskStatusFilter, setTaskStatusFilter] = useState('');
  const [showAllTasks, setShowAllTasks] = useState(false);

  // Modal Nuevo Proyecto
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showLaunchWizard, setShowLaunchWizard] = useState(false);
  const [clients, setClients] = useState<Client[]>([]);
  const [approvedQuotes, setApprovedQuotes] = useState<Quote[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [creating, setCreating] = useState(false);

  const [newQuoteId, setNewQuoteId] = useState<number | ''>('');
  const [newClientId, setNewClientId] = useState<number | ''>('');
  const [newName, setNewName] = useState('');
  const [newPmId, setNewPmId] = useState<number | ''>('');
  const [newStartDate, setNewStartDate] = useState('');
  const [newTargetEnd, setNewTargetEnd] = useState('');
  const [newIibbRate, setNewIibbRate] = useState('3.5');

  // Carga del equipo
  const [resourceLoad, setResourceLoad] = useState<ResourceLoadResponse | null>(null);
  const [loadingLoad, setLoadingLoad] = useState(false);
  const [loadWeekOffset, setLoadWeekOffset] = useState(0);

  // Modal Cargar Horas rápido
  const [timeModalTask, setTimeModalTask] = useState<MyTaskItem | null>(null);
  const [logHours, setLogHours] = useState('2');
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [logNotes, setLogNotes] = useState('');
  const [savingLog, setSavingLog] = useState(false);

  const [error, setError] = useState('');

  const loadProjects = useCallback(async () => {
    setLoadingProjects(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);
      const qs = params.toString();
      const data = await api.get<ProjectSummary[]>(`/api/projects${qs ? `?${qs}` : ''}`);
      setProjects(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando proyectos');
    } finally {
      setLoadingProjects(false);
    }
  }, [q, statusFilter]);

  const loadTasks = useCallback(async () => {
    setLoadingTasks(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (taskStatusFilter) params.set('status', taskStatusFilter);
      if (isPrivileged && showAllTasks) params.set('all', 'true');
      const qs = params.toString();
      const data = await api.get<MyTaskItem[]>(`/api/projects/my-tasks${qs ? `?${qs}` : ''}`);
      setTasks(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando tareas');
    } finally {
      setLoadingTasks(false);
    }
  }, [taskStatusFilter, isPrivileged, showAllTasks]);

  const loadResourceLoad = useCallback(async () => {
    if (!isPrivileged) return;
    setLoadingLoad(true);
    setError('');
    try {
      const now = new Date();
      const dayOfWeek = now.getDay();
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const startMs =
        Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday) +
        loadWeekOffset * 7 * 24 * 60 * 60 * 1000;
      const endMs = startMs + 20 * 24 * 60 * 60 * 1000; // 3 semanas
      const from = new Date(startMs).toISOString().slice(0, 10);
      const to = new Date(endMs).toISOString().slice(0, 10);
      const data = await api.get<ResourceLoadResponse>(
        `/api/projects/resource-load?from=${from}&to=${to}`,
      );
      setResourceLoad(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando carga operativa');
    } finally {
      setLoadingLoad(false);
    }
  }, [isPrivileged, loadWeekOffset]);

  useEffect(() => {
    if (tab === 'projects') loadProjects();
  }, [tab, loadProjects]);

  useEffect(() => {
    if (tab === 'tasks') loadTasks();
  }, [tab, loadTasks]);

  useEffect(() => {
    if (tab === 'load') loadResourceLoad();
  }, [tab, loadResourceLoad]);

  const openCreateModal = async () => {
    setShowCreateModal(true);
    try {
      const [clientsRes, quotesRes, ownersRes] = await Promise.all([
        api.get<PaginatedResponse<Client>>('/api/clients?pageSize=100'),
        api.get<PaginatedResponse<Quote>>('/api/quotes?status=APPROVED&pageSize=50'),
        isPrivileged ? api.get<TeamMember[]>('/api/opportunities/owners') : Promise.resolve([]),
      ]);
      setClients(clientsRes.items);
      setApprovedQuotes(quotesRes.items);
      setTeam(ownersRes);
    } catch {
      // No bloquear apertura
    }
  };

  const handleSelectApprovedQuote = (quoteIdStr: string) => {
    const qId = quoteIdStr ? Number(quoteIdStr) : '';
    setNewQuoteId(qId);
    if (qId) {
      const found = approvedQuotes.find((qt) => qt.id === qId);
      if (found) {
        if (found.clientId) setNewClientId(found.clientId);
        if (found.projectName) setNewName(found.projectName);
      }
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      const created = await api.post<ProjectSummary>('/api/projects', {
        name: newName.trim() || undefined,
        clientId: newClientId || undefined,
        quoteId: newQuoteId || null,
        pmId: newPmId || undefined,
        startDate: newStartDate || null,
        targetEndDate: newTargetEnd || null,
        iibbRatePct: Number(newIibbRate) || 3.5,
      });
      setShowCreateModal(false);
      navigate(`/projects/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando proyecto');
    } finally {
      setCreating(false);
    }
  };

  const handleQuickTaskStatus = async (task: MyTaskItem, status: TaskStatus) => {
    try {
      await api.patch(`/api/tasks/${task.id}`, { status });
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando tarea');
    }
  };

  const handleQuickLogTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timeModalTask) return;
    setSavingLog(true);
    try {
      await api.post(`/api/tasks/${timeModalTask.id}/time-logs`, {
        hours: Number(logHours),
        date: logDate || undefined,
        notes: logNotes.trim() || null,
      });
      setTimeModalTask(null);
      setLogNotes('');
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error registrando horas');
    } finally {
      setSavingLog(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#112240]">Proyectos & Tareas</h1>
          <p className="text-sm text-slate-500">
            Ejecución de obras, control de materiales, avances y horas del equipo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setTab('projects')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                tab === 'projects'
                  ? 'bg-[#112240] text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <FolderKanban className="h-3.5 w-3.5" />
              Proyectos
            </button>
            <button
              type="button"
              onClick={() => setTab('tasks')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                tab === 'tasks'
                  ? 'bg-[#112240] text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              Mis Tareas
            </button>
            {isPrivileged && (
              <button
                type="button"
                onClick={() => setTab('load')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  tab === 'load'
                    ? 'bg-[#112240] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Carga del Equipo
              </button>
            )}
          </div>

          {isPrivileged && (
            <button
              type="button"
              onClick={() => setShowLaunchWizard(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#2295c4]"
            >
              <Plus className="h-4 w-4" />
              Nuevo Proyecto
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {tab === 'projects' ? (
        <div className="space-y-4">
          {/* Filtros Proyectos */}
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

          {loadingProjects ? (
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
                        <span className="font-mono text-xs font-bold text-[#29A8DC]">
                          {p.code}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      <h2 className="mt-2 text-base font-bold text-[#112240] line-clamp-2">
                        {p.name}
                      </h2>
                      <div className="mt-0.5 text-xs font-medium text-slate-500">
                        {p.client.nombre} · PM: {p.pm.nombre}
                      </div>

                      {/* Barra de progreso */}
                      <div className="mt-4">
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="text-slate-500">
                            Avance ({p.metrics.tasksCompleted}/{p.metrics.tasksTotal} tareas)
                          </span>
                          <span className="font-bold text-[#112240]">
                            {p.metrics.progressPct}%
                          </span>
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
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Filtros Mis Tareas */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={taskStatusFilter}
                onChange={(e) => setTaskStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-[#29A8DC] focus:outline-none"
              >
                <option value="">Todos los estados</option>
                {Object.entries(TASK_STATUS_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>

              {isPrivileged && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  <input
                    type="checkbox"
                    checked={showAllTasks}
                    onChange={(e) => setShowAllTasks(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#29A8DC]"
                  />
                  Ver tareas de todo el equipo
                </label>
              )}
            </div>

            <span className="text-xs text-slate-500">{tasks.length} tareas</span>
          </div>

          {loadingTasks ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Cargando tareas...
            </div>
          ) : tasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No tenés tareas asignadas con estos filtros.
            </div>
          ) : (
            <div className="space-y-3">
              {tasks.map((t) => {
                const prioMeta = TASK_PRIORITY_META[t.priority];
                const overdue =
                  t.status !== 'COMPLETADA' && t.dueDate && new Date(t.dueDate).getTime() < Date.now();
                return (
                  <div
                    key={t.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/projects/${t.project.id}`}
                          className="font-mono text-xs font-bold text-[#29A8DC] hover:underline"
                        >
                          {t.project.code}
                        </Link>
                        <span className="text-xs text-slate-500">
                          {t.project.name} · {t.project.client.nombre}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${prioMeta.badgeClass}`}
                        >
                          {prioMeta.label}
                        </span>
                      </div>

                      <div className="text-sm font-bold text-[#112240]">{t.title}</div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        {t.phase && <span>Fase: {t.phase.name}</span>}
                        {t.assignee && <span>Resp: {t.assignee.nombre}</span>}
                        {t.dueDate && (
                          <span className={overdue ? 'font-semibold text-rose-600' : ''}>
                            Vence: {formatDate(t.dueDate)}
                          </span>
                        )}
                        <span>
                          Horas: {t.loggedHours}h / {t.estimatedHours}h · Avance: {t.progressPct}%
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={t.status}
                        onChange={(e) => handleQuickTaskStatus(t, e.target.value as TaskStatus)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#29A8DC] focus:outline-none"
                      >
                        {Object.entries(TASK_STATUS_META).map(([key, meta]) => (
                          <option key={key} value={key}>
                            {meta.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          setTimeModalTask(t);
                          setLogHours('2');
                          setLogNotes('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#112240] hover:bg-slate-50"
                      >
                        <Clock className="h-3.5 w-3.5 text-[#29A8DC]" />
                        Cargar Horas
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'load' && isPrivileged && (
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

          {loadingLoad || !resourceLoad ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Cargando disponibilidad del equipo...
            </div>
          ) : (
            (() => {
              const dayMs = 24 * 60 * 60 * 1000;
              const [fy, fm, fd] = resourceLoad.from.split('-').map(Number);
              const [ty, tm, td] = resourceLoad.to.split('-').map(Number);
              const startMs = Date.UTC(fy, fm - 1, fd, 12, 0, 0);
              const endMs = Date.UTC(ty, tm - 1, td, 12, 0, 0);
              const totalDays = Math.max(1, Math.round((endMs - startMs) / dayMs) + 1);
              const days = Array.from({ length: totalDays }, (_, i) => startMs + i * dayMs);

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
                                {d.toLocaleDateString('es-AR', { weekday: 'narrow', timeZone: 'UTC' })}
                              </div>
                              <div>{d.getUTCDate()}</div>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {resourceLoad.users.map((u) => {
                        const overlapDays = days.filter((dMs) => {
                          const count = u.assignedTasks.filter((t) => {
                            if (!t.startDate || !t.dueDate) return false;
                            const [sy, sm, sd] = t.startDate.slice(0, 10).split('-').map(Number);
                            const [ey, em, ed] = t.dueDate.slice(0, 10).split('-').map(Number);
                            const ts = Date.UTC(sy, sm - 1, sd, 12, 0, 0);
                            const te = Date.UTC(ey, em - 1, ed, 12, 0, 0);
                            return dMs >= ts && dMs <= te;
                          }).length;
                          return count > 1;
                        }).length;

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
                              const activeHere = u.assignedTasks.filter((t) => {
                                if (!t.startDate || !t.dueDate) return false;
                                const [sy, sm, sd] = t.startDate.slice(0, 10).split('-').map(Number);
                                const [ey, em, ed] = t.dueDate.slice(0, 10).split('-').map(Number);
                                const ts = Date.UTC(sy, sm - 1, sd, 12, 0, 0);
                                const te = Date.UTC(ey, em - 1, ed, 12, 0, 0);
                                return dMs >= ts && dMs <= te;
                              });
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
      )}

      {/* Modal Nuevo Proyecto */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#112240]">Nuevo Proyecto</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Importar desde Presupuesto Aprobado (opcional)
                </label>
                <select
                  value={newQuoteId}
                  onChange={(e) => handleSelectApprovedQuote(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                >
                  <option value="">Crear proyecto desde cero...</option>
                  {approvedQuotes.map((qt) => (
                    <option key={qt.id} value={qt.id}>
                      {qt.numero} - {qt.projectName || qt.client?.nombre || 'Sin título'} (
                      {formatMoney(qt.total, qt.currency)})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-400">
                  Si elegís un presupuesto, se importan automáticamente el alcance, materiales y horas estimadas.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Cliente *
                </label>
                <select
                  required={!newQuoteId}
                  value={newClientId}
                  onChange={(e) => setNewClientId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                >
                  <option value="">Seleccionar cliente...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Nombre del Proyecto *
                </label>
                <input
                  required
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej: Instalación CCTV Planta Norte"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Project Manager
                  </label>
                  <select
                    value={newPmId}
                    onChange={(e) => setNewPmId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                  >
                    <option value="">Asignarme a mí</option>
                    {team.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nombre} ({u.role})
                      </option>
                    ))}
                  </select>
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
                    value={newIibbRate}
                    onChange={(e) => setNewIibbRate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Fecha inicio
                  </label>
                  <input
                    type="date"
                    value={newStartDate}
                    onChange={(e) => setNewStartDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Fecha entrega estimada
                  </label>
                  <input
                    type="date"
                    value={newTargetEnd}
                    onChange={(e) => setNewTargetEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
                >
                  {creating ? 'Creando...' : 'Crear Proyecto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Cargar Horas */}
      {timeModalTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-[#112240]">Cargar Horas</h2>
              <button
                type="button"
                onClick={() => setTimeModalTask(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleQuickLogTime} className="mt-4 space-y-3">
              <div className="text-xs text-slate-500">
                Tarea: <span className="font-semibold text-[#112240]">{timeModalTask.title}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Horas *</label>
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
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Fecha</label>
                  <input
                    type="date"
                    value={logDate}
                    onChange={(e) => setLogDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Nota</label>
                <textarea
                  rows={2}
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder="Trabajo realizado..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTimeModalTask(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingLog}
                  className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4]"
                >
                  {savingLog ? 'Guardando...' : 'Registrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <LaunchProjectWizardModal
        open={showLaunchWizard}
        onClose={() => setShowLaunchWizard(false)}
      />
    </div>
  );
}
