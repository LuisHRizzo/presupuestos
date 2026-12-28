import { formatDate } from '../../lib/format';
import type { UpdateStatusResponse } from '../../types/updates';

export function UpdateStatusCards({ statusData }: { statusData: UpdateStatusResponse }) {
  const candidate = statusData.availableCandidate;
  return (
    <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
      <div className="rounded-lg border border-slate-200 p-3.5">
        <div className="text-[11px] font-bold uppercase text-slate-400">Versión instalada</div>
        <div className="mt-1 font-mono text-xs font-semibold text-[#112240]">
          {statusData.installedVersion?.label || 'Sin datos'}
        </div>
        {statusData.installedVersion && (
          <div className="mt-1 space-y-0.5 font-mono text-[11px] text-slate-500">
            <div>BE: {statusData.installedVersion.backendDigestShort}</div>
            <div>FE: {statusData.installedVersion.frontendDigestShort}</div>
          </div>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 p-3.5">
        <div className="text-[11px] font-bold uppercase text-slate-400">Disponible en develop</div>
        <div className="mt-1 font-mono text-xs font-semibold text-[#112240]">
          {candidate
            ? candidate.expired
              ? `${candidate.label} (expirada, volvé a consultar)`
              : candidate.label
            : 'Sin cambios pendientes'}
        </div>
        {candidate && !candidate.expired && (
          <div className="mt-1 space-y-0.5 font-mono text-[11px] text-slate-500">
            <div>BE: {candidate.backendDigestShort}</div>
            <div>FE: {candidate.frontendDigestShort}</div>
          </div>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 p-3.5">
        <div className="text-[11px] font-bold uppercase text-slate-400">
          Última consulta / resultado
        </div>
        <div className="mt-1 text-xs text-slate-700">
          {statusData.lastCheckedAt ? formatDate(statusData.lastCheckedAt) : 'Nunca consultado'}
        </div>
        {statusData.lastResult && (
          <div
            className={`mt-1 text-[11px] font-medium ${
              statusData.lastResult.status === 'SUCCEEDED' ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {statusData.lastResult.message}
          </div>
        )}
      </div>
    </div>
  );
}
