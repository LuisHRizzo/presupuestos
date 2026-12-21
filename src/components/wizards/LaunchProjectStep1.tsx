import { ArrowRight } from 'lucide-react';
import { formatMoney } from '../../lib/format';
import type { Client, Opportunity, Quote } from '../../types';

interface LaunchProjectStep1Props {
  initialOpportunity?: Opportunity | null;
  quotes: Quote[];
  clients: Client[];
  quoteId: number | '';
  clientId: number | '';
  name: string;
  hasPO: boolean;
  poNumber: string;
  poDate: string;
  onSelectQuote: (val: string) => void;
  onChangeClientId: (val: number | '') => void;
  onChangeName: (val: string) => void;
  onChangeHasPO: (val: boolean) => void;
  onChangePoNumber: (val: string) => void;
  onChangePoDate: (val: string) => void;
  onNext: () => void;
}

export function LaunchProjectStep1({
  initialOpportunity,
  quotes,
  clients,
  quoteId,
  clientId,
  name,
  hasPO,
  poNumber,
  poDate,
  onSelectQuote,
  onChangeClientId,
  onChangeName,
  onChangeHasPO,
  onChangePoNumber,
  onChangePoDate,
  onNext,
}: LaunchProjectStep1Props) {
  return (
    <div className="mt-4 space-y-3">
      <h3 className="text-sm font-bold text-[#112240]">1. Datos del Proyecto y OC</h3>

      {!initialOpportunity && (
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Importar desde Presupuesto Aprobado (opcional)
          </label>
          <select
            value={quoteId}
            onChange={(e) => onSelectQuote(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="">Crear sin presupuesto vinculado...</option>
            {quotes.map((qt) => (
              <option key={qt.id} value={qt.id}>
                {qt.numero} — {qt.projectName || qt.client?.nombre} (
                {formatMoney(qt.total, qt.currency)})
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-600">Cliente *</label>
        <select
          disabled={Boolean(initialOpportunity)}
          value={clientId}
          onChange={(e) => onChangeClientId(e.target.value ? Number(e.target.value) : '')}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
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
          type="text"
          value={name}
          onChange={(e) => onChangeName(e.target.value)}
          placeholder="Ej: CCTV + Control de Accesos Planta Sur"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
      </div>

      {initialOpportunity && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-[#112240]">
            <input
              type="checkbox"
              checked={hasPO}
              onChange={(e) => onChangeHasPO(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Tiene Orden de Compra (OC) recibida
          </label>
          {hasPO && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={poNumber}
                onChange={(e) => onChangePoNumber(e.target.value)}
                placeholder="N° Orden de Compra"
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
              <input
                type="date"
                value={poDate}
                onChange={(e) => onChangePoDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
            </div>
          )}
        </div>
      )}

      <div className="flex justify-end pt-2">
        <button
          type="button"
          disabled={!clientId || !name.trim()}
          onClick={onNext}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4] disabled:opacity-40"
        >
          Siguiente
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
