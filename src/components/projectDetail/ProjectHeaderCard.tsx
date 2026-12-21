import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  Package,
  RefreshCw,
  Trash2,
  TrendingUp,
  Unlock,
} from 'lucide-react';
import { PROJECT_STATUS_META, formatDate, formatMoney } from '../../lib/format';
import type { ProjectDetail, ProjectStatus } from '../../types';

interface ProjectHeaderCardProps {
  project: ProjectDetail;
  isAdmin: boolean;
  isPrivileged: boolean;
  syncingDolibarr: boolean;
  onStatusChange: (status: ProjectStatus) => void;
  onSyncDolibarr: () => void;
  onRequestLockToggle: (lock: boolean) => void;
  onRequestDelete: () => void;
}

export function ProjectHeaderCard({
  project,
  isAdmin,
  isPrivileged,
  syncingDolibarr,
  onStatusChange,
  onSyncDolibarr,
  onRequestLockToggle,
  onRequestDelete,
}: ProjectHeaderCardProps) {
  const statusMeta = PROJECT_STATUS_META[project.status];

  return (
    <>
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
              {project.dolibarrId && (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  Dolibarr #{project.dolibarrId}
                </span>
              )}
            </div>
          </div>
        </div>

        {isPrivileged && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncingDolibarr}
              onClick={onSyncDolibarr}
              title="Enviar o actualizar proyecto en Dolibarr CRM"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#112240] hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#29A8DC] ${syncingDolibarr ? 'animate-spin' : ''}`}
              />
              {project.dolibarrId ? 'Actualizar Dolibarr' : 'Enviar a Dolibarr'}
            </button>
            <select
              disabled={Boolean(project.isLocked)}
              value={project.status}
              onChange={(e) => onStatusChange(e.target.value as ProjectStatus)}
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
                onClick={() => onRequestLockToggle(!project.isLocked)}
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
                onClick={onRequestDelete}
                title="Enviar proyecto a papelera"
                className="rounded-lg border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>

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
              onClick={() => onRequestLockToggle(false)}
              className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
            >
              Desbloquear
            </button>
          )}
        </div>
      )}
    </>
  );
}

interface ProjectKpisGridProps {
  project: ProjectDetail;
  isPrivileged: boolean;
}

export function ProjectKpisGrid({ project, isPrivileged }: ProjectKpisGridProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Avance General</span>
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        </div>
        <div className="mt-1 text-xl font-bold text-[#112240]">{project.metrics.progressPct}%</div>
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
  );
}
