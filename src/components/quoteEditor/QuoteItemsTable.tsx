import { Trash2 } from 'lucide-react';
import { formatMoney, round2 } from '../../lib/format';
import type { Currency } from '../../types';
import type { ComputedQuotePreview, DraftLine } from './types';

interface QuoteItemsTableProps {
  computed: ComputedQuotePreview;
  currency: Currency;
  isPrivileged: boolean;
  referenceMarkupPct: number;
  defaultConfigRefPct: number;
  onUpdateLine: (localId: string, patch: Partial<DraftLine>) => void;
  onRemoveLine: (localId: string) => void;
}

export function QuoteItemsTable({
  computed,
  currency,
  isPrivileged,
  referenceMarkupPct,
  defaultConfigRefPct,
  onUpdateLine,
  onRemoveLine,
}: QuoteItemsTableProps) {
  return (
    <>
      <datalist id="option-group-suggestions">
        <option value="Equipamiento Base – Opción 2" />
        <option value="Equipamiento Adicional – Primer Anillo" />
        <option value="Opción 1 – Solución Integral" />
        <option value="Opción 2 – Solución Base" />
        <option value="Opcional" />
      </datalist>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3">Código</th>
                <th className="px-3 py-3">Descripción</th>
                <th className="px-3 py-3">Opción / Grupo</th>
                {isPrivileged && <th className="px-3 py-3 text-center">Ref %</th>}
                <th className="px-3 py-3 text-right">Ref. USD</th>
                <th className="px-3 py-3 text-right">P. Unit ({currency})</th>
                <th className="px-3 py-3 text-center">Desc %</th>
                <th className="px-3 py-3 text-center">IVA %</th>
                <th className="px-3 py-3 text-center">Cant.</th>
                <th className="px-3 py-3 text-right">Total</th>
                <th className="px-3 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {computed.detailed.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Todavía no hay ítems. Buscá un producto, cargá un kit o agregá un servicio.
                  </td>
                </tr>
              )}
              {computed.detailed.map((line) => (
                <tr key={line.localId} className="hover:bg-slate-50/70">
                  <td className="px-3 py-2.5 text-xs font-semibold text-slate-600">
                    {line.codigo}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-slate-800">{line.descripcion}</div>
                    <div className="text-[11px] text-slate-400">
                      {line.itemType} {line.marca ? `• ${line.marca}` : ''}
                      {line.isPriceStale && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          ⚠ Precio &gt;{line.priceAgeDays}d
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="text"
                      list="option-group-suggestions"
                      value={line.optionGroup ?? ''}
                      onChange={(e) => onUpdateLine(line.localId, { optionGroup: e.target.value })}
                      placeholder="Ej. Equipamiento Base"
                      className="w-36 rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                  </td>
                  {isPrivileged && (
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="number"
                        min="0"
                        max="300"
                        step="0.5"
                        placeholder={String(referenceMarkupPct)}
                        value={line.referenceMarkupPct ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          onUpdateLine(line.localId, {
                            referenceMarkupPct: raw === '' ? null : parseFloat(raw) || 0,
                          });
                        }}
                        className="w-16 rounded border border-purple-200 bg-purple-50/40 px-1.5 py-1 text-center text-xs text-purple-900"
                      />
                    </td>
                  )}
                  <td className="px-3 py-2.5 text-right text-xs text-slate-600">
                    {line.itemType === 'PRODUCT' ? (
                      formatMoney(line.precioReferenciaUsd, 'USD')
                    ) : (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.precioReferenciaUsd}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value) || 0;
                          onUpdateLine(line.localId, {
                            precioReferenciaUsd: v,
                            ...(isPrivileged
                              ? { costoBaseUsd: round2(v / (1 + defaultConfigRefPct / 100)) }
                              : {}),
                          });
                        }}
                        className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-xs"
                      />
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium text-slate-800">
                    {formatMoney(line.unitPrice, currency)}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={line.descuentoPct}
                      onChange={(e) =>
                        onUpdateLine(line.localId, {
                          descuentoPct: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-16 rounded border border-slate-300 px-2 py-1 text-center text-xs"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <select
                      value={line.ivaPct}
                      onChange={(e) =>
                        onUpdateLine(line.localId, { ivaPct: parseFloat(e.target.value) })
                      }
                      className="rounded border border-slate-300 px-1.5 py-1 text-xs"
                    >
                      <option value={21}>21%</option>
                      <option value={10.5}>10.5%</option>
                      <option value={0}>0%</option>
                    </select>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <input
                      type="number"
                      min="1"
                      value={line.cantidad}
                      onChange={(e) =>
                        onUpdateLine(line.localId, {
                          cantidad: Math.max(parseInt(e.target.value, 10) || 1, 1),
                        })
                      }
                      className="w-16 rounded border border-slate-300 px-2 py-1 text-center text-xs"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-[#112240]">
                    {formatMoney(line.lineTotal, currency)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onRemoveLine(line.localId)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col justify-between gap-4 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
          {isPrivileged ? (
            <div className="rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs text-purple-900">
              <span className="font-semibold">Métricas internas:</span> Costo real{' '}
              <strong>{formatMoney(computed.totalCostoUsd, 'USD')}</strong> • Referencia{' '}
              <strong>{formatMoney(computed.totalRefUsd, 'USD')}</strong>
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              ⚠ Precios sujetos a disponibilidad y stock de distribuidores.
            </div>
          )}

          <div className="min-w-[240px] space-y-1 text-right text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span>{formatMoney(computed.subtotal, currency)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>IVA:</span>
              <span>{formatMoney(computed.totalIva, currency)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-1 text-base font-bold text-[#112240]">
              <span>TOTAL:</span>
              <span>{formatMoney(computed.total, currency)}</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
