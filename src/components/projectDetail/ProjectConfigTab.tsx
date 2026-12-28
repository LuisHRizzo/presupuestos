import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { ProjectDetail } from '../../types';
import { ProjectQuoteLinkCard } from './ProjectQuoteLinkCard';
import type { ProjectTeamMember } from './types';

interface ProjectConfigTabProps {
  project: ProjectDetail;
  team: ProjectTeamMember[];
  isPrivileged: boolean;
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
}

export function ProjectConfigTab({
  project,
  team,
  isPrivileged,
  onReload,
  onError,
}: ProjectConfigTabProps) {
  const [cfgName, setCfgName] = useState(project.name);
  const [cfgDesc, setCfgDesc] = useState(project.description || '');
  const [cfgPmId, setCfgPmId] = useState<number | ''>(project.pmId);
  const [cfgEstHours, setCfgEstHours] = useState(String(project.estimatedHours ?? 0));
  const [cfgIibb, setCfgIibb] = useState(String(project.iibbRatePct ?? 3.5));
  const [cfgStart, setCfgStart] = useState(project.startDate ? project.startDate.slice(0, 10) : '');
  const [cfgTargetEnd, setCfgTargetEnd] = useState(
    project.targetEndDate ? project.targetEndDate.slice(0, 10) : '',
  );
  const [cfgScope, setCfgScope] = useState(project.scope || '');
  const [cfgOutOfScope, setCfgOutOfScope] = useState(project.outOfScope || '');
  const [savingCfg, setSavingCfg] = useState(false);

  useEffect(() => {
    setCfgName(project.name);
    setCfgDesc(project.description || '');
    setCfgPmId(project.pmId);
    setCfgEstHours(String(project.estimatedHours ?? 0));
    setCfgIibb(String(project.iibbRatePct ?? 3.5));
    setCfgStart(project.startDate ? project.startDate.slice(0, 10) : '');
    setCfgTargetEnd(project.targetEndDate ? project.targetEndDate.slice(0, 10) : '');
    setCfgScope(project.scope || '');
    setCfgOutOfScope(project.outOfScope || '');
  }, [project]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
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
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error guardando configuración');
    } finally {
      setSavingCfg(false);
    }
  };

  return (
    <div className="space-y-4">
      {isPrivileged && (
        <ProjectQuoteLinkCard project={project} onReload={onReload} onError={onError} />
      )}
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
            <label className="mb-1 block text-xs font-semibold text-slate-600">Fecha inicio</label>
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
    </div>
  );
}
