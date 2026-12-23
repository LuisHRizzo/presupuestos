import { UserPlus } from 'lucide-react';
import type { Client, Currency, QuoteDocumentType, SaleMode } from '../../types';

interface QuoteCommercialCardProps {
  projectName: string;
  onChangeProjectName: (v: string) => void;
  clientId: number | '';
  clients: Client[];
  onChangeClientId: (v: number | '') => void;
  onOpenQuickClient: () => void;
  documentType: QuoteDocumentType;
  onChangeDocumentType: (v: QuoteDocumentType) => void;
  modalidad: SaleMode;
  onChangeModalidad: (v: SaleMode) => void;
  currency: Currency;
  onChangeCurrency: (v: Currency) => void;
  exchangeRate: number;
  onChangeExchangeRate: (v: number) => void;
  sellerMarkupPct: number;
  onChangeSellerMarkupPct: (v: number) => void;
  isPrivileged: boolean;
  referenceMarkupPct: number;
  onChangeReferenceMarkupPct: (v: number) => void;
  ownerUserId?: number | '';
  owners?: Array<{ id: number; nombre: string; email: string }>;
  onChangeOwnerUserId?: (v: number | '') => void;
}

export function QuoteCommercialCard({
  projectName,
  onChangeProjectName,
  clientId,
  clients,
  onChangeClientId,
  onOpenQuickClient,
  documentType,
  onChangeDocumentType,
  modalidad,
  onChangeModalidad,
  currency,
  onChangeCurrency,
  exchangeRate,
  onChangeExchangeRate,
  sellerMarkupPct,
  onChangeSellerMarkupPct,
  isPrivileged,
  referenceMarkupPct,
  onChangeReferenceMarkupPct,
  ownerUserId,
  owners,
  onChangeOwnerUserId,
}: QuoteCommercialCardProps) {
  return (
    <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
      <div className="lg:col-span-2">
        <label className="mb-1 block text-xs font-semibold text-slate-600">Proyecto / Título</label>
        <input
          type="text"
          value={projectName}
          onChange={(e) => onChangeProjectName(e.target.value)}
          placeholder="Ej. Sistema CCTV + Alarma — Depósito Sur"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
        />
      </div>

      <div className="lg:col-span-2">
        <label className="mb-1 block text-xs font-semibold text-slate-600">Cliente</label>
        <div className="flex gap-2">
          <select
            value={clientId}
            onChange={(e) => onChangeClientId(e.target.value ? Number(e.target.value) : '')}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
          >
            <option value="">-- Sin cliente asignado --</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre} {c.cuit ? `(${c.cuit})` : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onOpenQuickClient}
            title="Crear cliente rápido"
            className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-slate-600 hover:bg-slate-50"
          >
            <UserPlus className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-600">Tipo de documento</label>
        <select
          value={documentType}
          onChange={(e) => onChangeDocumentType(e.target.value as QuoteDocumentType)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-[#071A2B] outline-none focus:border-[#29A8DC]"
        >
          <option value="PRESUPUESTO">Presupuesto Comercial</option>
          <option value="CARTA_OFERTA">Carta Oferta Formal</option>
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-600">Modalidad</label>
        <select
          value={modalidad}
          onChange={(e) => onChangeModalidad(e.target.value as SaleMode)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
        >
          <option value="IOTEC">Metodología IOTEC (Integral)</option>
          <option value="VENTA_RAPIDA">Venta Rápida (Solo equipos)</option>
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-600">Moneda</label>
        <select
          value={currency}
          onChange={(e) => onChangeCurrency(e.target.value as Currency)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
        >
          <option value="USD">Dólares (USD)</option>
          <option value="ARS">Pesos (ARS)</option>
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-600">
          Tipo de cambio (ARS/USD)
        </label>
        <input
          type="number"
          min="1"
          step="0.01"
          disabled={currency !== 'ARS'}
          value={currency === 'ARS' ? exchangeRate : 1}
          onChange={(e) => onChangeExchangeRate(parseFloat(e.target.value) || 1)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0] disabled:bg-slate-100"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-600">
          Tu Markup / Ganancia (%)
        </label>
        <input
          type="number"
          min="0"
          step="0.5"
          value={sellerMarkupPct}
          onChange={(e) => onChangeSellerMarkupPct(parseFloat(e.target.value) || 0)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-[#112240] outline-none focus:border-[#00a3e0]"
        />
      </div>

      {isPrivileged && (
        <div>
          <label className="mb-1 block text-xs font-semibold text-purple-800">
            Markup Referencia (%) <span className="text-[10px] font-normal">(Interno)</span>
          </label>
          <input
            type="number"
            min="0"
            step="0.5"
            value={referenceMarkupPct}
            onChange={(e) => onChangeReferenceMarkupPct(parseFloat(e.target.value) || 0)}
            className="w-full rounded-lg border border-purple-300 bg-purple-50/50 px-3 py-2 text-sm font-semibold text-purple-900 outline-none focus:border-purple-500"
          />
        </div>
      )}

      {isPrivileged && owners && owners.length > 0 && onChangeOwnerUserId && (
        <div className="lg:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Responsable / Contacto Comercial
          </label>
          <select
            value={ownerUserId ?? ''}
            onChange={(e) => onChangeOwnerUserId(e.target.value ? Number(e.target.value) : '')}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#29A8DC]"
          >
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre} ({o.email})
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
