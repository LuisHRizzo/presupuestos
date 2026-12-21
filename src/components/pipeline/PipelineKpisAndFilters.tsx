import { AlertTriangle, CheckCircle2, Search, TrendingUp, UserCheck, X } from 'lucide-react';
import { OPPORTUNITY_STAGES, OPPORTUNITY_STAGE_META, formatMoney } from '../../lib/format';
import type { OpportunityMetrics } from '../../types';
import type { PipelineOwner } from './types';

interface PipelineKpisAndFiltersProps {
  metrics: OpportunityMetrics;
  q: string;
  stageFilter: string;
  currencyFilter: string;
  ownerFilter: string;
  clientFilter: string;
  isPrivileged: boolean;
  owners: PipelineOwner[];
  onChangeQ: (value: string) => void;
  onChangeStage: (value: string) => void;
  onChangeCurrency: (value: string) => void;
  onChangeOwner: (value: string) => void;
  onClearClient: () => void;
}

export function PipelineKpisAndFilters({
  metrics,
  q,
  stageFilter,
  currencyFilter,
  ownerFilter,
  clientFilter,
  isPrivileged,
  owners,
  onChangeQ,
  onChangeStage,
  onChangeCurrency,
  onChangeOwner,
  onClearClient,
}: PipelineKpisAndFiltersProps) {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Embudo Abierto ({metrics.openCount})</span>
            <TrendingUp className="h-4 w-4 text-[#29A8DC]" />
          </div>
          <div className="mt-2 text-lg font-bold text-[#112240]">
            {formatMoney(metrics.openTotalUsd, 'USD')}
          </div>
          <div className="text-xs text-slate-500">
            ARS: {formatMoney(metrics.openTotalArs, 'ARS')}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Forecast Ponderado</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-lg font-bold text-emerald-700">
            {formatMoney(metrics.weightedUsd, 'USD')}
          </div>
          <div className="text-xs text-slate-500">
            ARS: {formatMoney(metrics.weightedArs, 'ARS')}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Tasa de Conversión</span>
            <UserCheck className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-lg font-bold text-[#112240]">{metrics.conversionRatePct}%</div>
          <div className="text-xs text-slate-500">
            {metrics.wonCount} ganadas · {metrics.lostCount} perdidas
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Alertas Comerciales</span>
            <AlertTriangle
              className={`h-4 w-4 ${
                metrics.overdueFollowUps + metrics.expiringQuotes > 0
                  ? 'text-amber-500'
                  : 'text-slate-400'
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-lg font-bold text-[#112240]">{metrics.overdueFollowUps}</span>
            <span className="text-xs text-slate-500">seguimientos vencidos</span>
          </div>
          <div className="text-xs text-slate-500">
            {metrics.expiringQuotes} presupuestos por vencer (7d)
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => onChangeQ(e.target.value)}
            placeholder="Buscar oportunidad, cliente u orden de compra..."
            className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm focus:border-[#29A8DC] focus:outline-none"
          />
        </div>

        <select
          value={stageFilter}
          onChange={(e) => onChangeStage(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-[#29A8DC] focus:outline-none"
        >
          <option value="">Todas las etapas</option>
          {OPPORTUNITY_STAGES.map((st) => (
            <option key={st} value={st}>
              {OPPORTUNITY_STAGE_META[st].label}
            </option>
          ))}
        </select>

        <select
          value={currencyFilter}
          onChange={(e) => onChangeCurrency(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-[#29A8DC] focus:outline-none"
        >
          <option value="">USD + ARS</option>
          <option value="USD">Solo USD</option>
          <option value="ARS">Solo ARS</option>
        </select>

        {isPrivileged && owners.length > 0 && (
          <select
            value={ownerFilter}
            onChange={(e) => onChangeOwner(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-[#29A8DC] focus:outline-none"
          >
            <option value="">Todos los responsables</option>
            {owners.map((u) => (
              <option key={u.id} value={String(u.id)}>
                {u.nombre}
              </option>
            ))}
          </select>
        )}

        {clientFilter && (
          <button
            type="button"
            onClick={onClearClient}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-700"
          >
            Cliente #{clientFilter}
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </>
  );
}
