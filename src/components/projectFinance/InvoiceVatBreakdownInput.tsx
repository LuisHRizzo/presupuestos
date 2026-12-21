import { Plus, Trash2 } from 'lucide-react';
import { formatMoney, round2 } from '../../lib/format';
import { summarizeVatRows, VAT_RATE_OPTIONS, type VatRowDraft } from '../../lib/invoiceVat';
import type { Currency } from '../../types';

interface InvoiceVatBreakdownInputProps {
  rows: VatRowDraft[];
  currency: Currency;
  onChange: (next: VatRowDraft[]) => void;
}

export function InvoiceVatBreakdownInput({
  rows,
  currency,
  onChange,
}: InvoiceVatBreakdownInputProps) {
  const summary = summarizeVatRows(rows);

  const updateRow = (index: number, patch: Partial<VatRowDraft>) => {
    onChange(rows.map((r, idx) => (idx === index ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    const usedRates = new Set(rows.map((r) => Number(r.ratePct)));
    const nextRate = VAT_RATE_OPTIONS.find((opt) => !usedRates.has(opt)) ?? 10.5;
    onChange([...rows, { ratePct: String(nextRate), netAmount: '' }]);
  };

  const removeRow = (index: number) => {
    if (rows.length <= 1) return;
    onChange(rows.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700">
          Neto Gravado por Alícuota de IVA *
        </span>
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center gap-1 rounded border border-sky-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-50"
        >
          <Plus className="h-3 w-3" />
          Agregar alícuota
        </button>
      </div>

      <div className="space-y-2">
        {rows.map((row, idx) => {
          const net = Number(row.netAmount) || 0;
          const iva = round2(net * ((Number(row.ratePct) || 0) / 100));
          return (
            <div key={idx} className="grid grid-cols-12 items-center gap-2">
              <div className="col-span-4">
                <select
                  value={row.ratePct}
                  onChange={(e) => updateRow(idx, { ratePct: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium"
                >
                  {VAT_RATE_OPTIONS.map((rate) => (
                    <option key={rate} value={String(rate)}>
                      {rate === 0 ? '0% / Exento' : `${rate}%`}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-5">
                <input
                  required={idx === 0}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Neto gravado"
                  value={row.netAmount}
                  onChange={(e) => updateRow(idx, { netAmount: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="col-span-2 text-right text-[11px] font-medium text-slate-600">
                {formatMoney(iva, currency)}
              </div>
              <div className="col-span-1 flex justify-end">
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(idx)}
                    title="Quitar alícuota"
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {rows.length > 1 && (
        <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-[11px] text-slate-600">
          <span>
            Neto total:{' '}
            <strong className="text-[#112240]">{formatMoney(summary.netAmount, currency)}</strong>
          </span>
          <span>
            IVA total:{' '}
            <strong className="text-[#112240]">{formatMoney(summary.ivaAmount, currency)}</strong>
          </span>
        </div>
      )}
    </div>
  );
}
