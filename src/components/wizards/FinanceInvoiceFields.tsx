import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { INVOICE_TYPE_META, formatMoney } from '../../lib/format';
import type { Currency, InvoiceType, Supplier } from '../../types';

export interface InvoiceFormState {
  invoiceType: InvoiceType;
  number: string;
  supplierId: number | '';
  netAmount: string;
  ivaRatePct: string;
  alreadyPaid: boolean;
  retIva: string;
  perIva: string;
  retIibb: string;
  perIibb: string;
  retGan: string;
}

interface FinanceInvoiceFieldsProps {
  mode: 'EMITIDA' | 'RECIBIDA';
  form: InvoiceFormState;
  date: string;
  currency: Currency;
  exchangeRate: string;
  suppliers: Supplier[];
  totalPreview: number;
  onChangeForm: (patch: Partial<InvoiceFormState>) => void;
  onChangeDate: (v: string) => void;
  onChangeCurrency: (v: Currency) => void;
  onChangeExchangeRate: (v: string) => void;
}

export function FinanceInvoiceFields({
  mode,
  form,
  date,
  currency,
  exchangeRate,
  suppliers,
  totalPreview,
  onChangeForm,
  onChangeDate,
  onChangeCurrency,
  onChangeExchangeRate,
}: FinanceInvoiceFieldsProps) {
  const [showTaxes, setShowTaxes] = useState(false);

  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Tipo</label>
          <select
            value={form.invoiceType}
            onChange={(e) => onChangeForm({ invoiceType: e.target.value as InvoiceType })}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
          >
            {Object.entries(INVOICE_TYPE_META).map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            N° Comprobante *
          </label>
          <input
            required
            type="text"
            value={form.number}
            onChange={(e) => onChangeForm({ number: e.target.value })}
            placeholder="0001-00001234"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {mode === 'RECIBIDA' && (
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Proveedor</label>
          <select
            value={form.supplierId}
            onChange={(e) =>
              onChangeForm({ supplierId: e.target.value ? Number(e.target.value) : '' })
            }
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="">Opcional / Otro</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Fecha</label>
          <input
            type="date"
            value={date}
            onChange={(e) => onChangeDate(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Moneda</label>
          <select
            value={currency}
            onChange={(e) => onChangeCurrency(e.target.value as Currency)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
          >
            <option value="ARS">ARS</option>
            <option value="USD">USD</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">TC</label>
          <input
            type="number"
            min="1"
            value={exchangeRate}
            onChange={(e) => onChangeExchangeRate(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Neto Gravado *</label>
          <input
            required
            type="number"
            min="0"
            step="0.01"
            value={form.netAmount}
            onChange={(e) => onChangeForm({ netAmount: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">IVA</label>
          <select
            value={form.ivaRatePct}
            onChange={(e) => onChangeForm({ ivaRatePct: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="21">21%</option>
            <option value="10.5">10.5%</option>
            <option value="27">27%</option>
            <option value="0">0% / Exento</option>
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5">
        <span className="text-xs font-medium text-slate-500">Total calculado</span>
        <span className="text-base font-bold text-[#112240]">
          {formatMoney(totalPreview, currency)}
        </span>
      </div>

      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
        <input
          type="checkbox"
          checked={form.alreadyPaid}
          onChange={(e) => onChangeForm({ alreadyPaid: e.target.checked })}
          className="h-4 w-4 rounded border-slate-300"
        />
        {mode === 'EMITIDA' ? 'Ya está cobrada' : 'Ya está pagada'}
      </label>

      <div>
        <button
          type="button"
          onClick={() => setShowTaxes(!showTaxes)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#29A8DC] hover:underline"
        >
          {showTaxes ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
          ¿Tiene retenciones o percepciones?
        </button>
        {showTaxes && (
          <div className="mt-2 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5">
            <div>
              <label className="block text-[10px] text-slate-500">Ret. IVA</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.retIva}
                onChange={(e) => onChangeForm({ retIva: e.target.value })}
                className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500">Per. IVA</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.perIva}
                onChange={(e) => onChangeForm({ perIva: e.target.value })}
                className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500">Ret. IIBB</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.retIibb}
                onChange={(e) => onChangeForm({ retIibb: e.target.value })}
                className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500">Per. IIBB</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.perIibb}
                onChange={(e) => onChangeForm({ perIibb: e.target.value })}
                className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500">Ret. Gan.</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.retGan}
                onChange={(e) => onChangeForm({ retGan: e.target.value })}
                className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              />
            </div>
          </div>
        )}
      </div>
    </>
  );
}
