import React from 'react';
import { formatMoney } from '../../lib/format';
import type { PublicQuote } from '../../types';

interface PublicBudgetEconomicTableProps {
  quote: PublicQuote;
}

function BudgetItemsTable({
  items,
  currency,
  hasDiscount,
  groupTitle,
  groupSubtotal,
  groupIva,
  groupTotal,
}: {
  items: PublicQuote['items'];
  currency: PublicQuote['currency'];
  hasDiscount: boolean;
  groupTitle?: string;
  groupSubtotal?: number;
  groupIva?: number;
  groupTotal?: number;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-300 print:overflow-visible">
      <table className="w-full text-left text-xs print:text-[10px]">
        <thead className="bg-[#0C3A5E] text-white">
          <tr>
            <th className="px-2.5 py-2.5 text-center print:px-1.5 print:py-1.5">Ítem</th>
            <th className="px-3 py-2.5 print:px-2 print:py-1.5">Concepto / Descripción</th>
            <th className="px-2.5 py-2.5 text-center print:px-1.5 print:py-1.5">Cant.</th>
            <th className="px-2.5 py-2.5 text-right print:px-1.5 print:py-1.5">P. Unit. Neto</th>
            {hasDiscount && (
              <th className="px-2.5 py-2.5 text-right print:px-1.5 print:py-1.5">Dto.</th>
            )}
            <th className="px-2.5 py-2.5 text-right print:px-1.5 print:py-1.5">IVA</th>
            <th className="px-2.5 py-2.5 text-right print:px-1.5 print:py-1.5">Subtotal Neto</th>
            <th className="px-3 py-2.5 text-right print:px-2 print:py-1.5">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {items.map((item, idx) => {
            const lineIva = item.totalLinea - item.subtotal;
            return (
              <tr
                key={`${groupTitle || 'flat'}-${idx}`}
                className={`avoid-break ${idx % 2 === 1 ? 'bg-[#F3F6F8]/60' : 'bg-white'}`}
              >
                <td className="font-mono-label px-2.5 py-2 text-center font-semibold text-[#0C3A5E] print:px-1.5 print:py-1.5">
                  {idx + 1}
                </td>
                <td className="px-3 py-2 print:px-2 print:py-1.5">
                  <div className="font-medium text-[#071A2B]">{item.descripcion}</div>
                  <div className="font-mono-label text-[10px] text-[#5F717E]">
                    {item.codigo}
                    {item.marca ? ` • ${item.marca}` : ''}
                  </div>
                </td>
                <td className="whitespace-nowrap px-2.5 py-2 text-center print:px-1.5 print:py-1.5">
                  {item.cantidad} {item.unidad || ''}
                </td>
                <td className="font-mono-label whitespace-nowrap px-2.5 py-2 text-right print:px-1.5 print:py-1.5">
                  {formatMoney(item.precioUnitario, currency)}
                </td>
                {hasDiscount && (
                  <td className="font-mono-label whitespace-nowrap px-2.5 py-2 text-right text-[#5F717E] print:px-1.5 print:py-1.5">
                    {item.descuentoPct > 0 ? `${item.descuentoPct}%` : '—'}
                  </td>
                )}
                <td className="font-mono-label whitespace-nowrap px-2.5 py-2 text-right text-[#5F717E] print:px-1.5 print:py-1.5">
                  {formatMoney(lineIva, currency)} ({item.ivaPct}%)
                </td>
                <td className="font-mono-label whitespace-nowrap px-2.5 py-2 text-right print:px-1.5 print:py-1.5">
                  {formatMoney(item.subtotal, currency)}
                </td>
                <td className="font-mono-label whitespace-nowrap px-3 py-2 text-right font-semibold text-[#071A2B] print:px-2 print:py-1.5">
                  {formatMoney(item.totalLinea, currency)}
                </td>
              </tr>
            );
          })}
          {groupTitle &&
            groupSubtotal !== undefined &&
            groupIva !== undefined &&
            groupTotal !== undefined && (
              <tr className="avoid-break border-t-2 border-[#0C3A5E] bg-[#F3F6F8] font-bold text-[#0C3A5E]">
                <td
                  colSpan={hasDiscount ? 6 : 5}
                  className="px-3 py-2 text-right text-[11px] uppercase"
                >
                  Subtotal {groupTitle}
                </td>
                <td className="font-mono-label whitespace-nowrap px-2.5 py-2 text-right text-[11px]">
                  {formatMoney(groupSubtotal, currency)}
                </td>
                <td className="font-mono-label whitespace-nowrap px-3 py-2 text-right text-xs">
                  {formatMoney(groupTotal, currency)}
                </td>
              </tr>
            )}
        </tbody>
      </table>
    </div>
  );
}

export function PublicBudgetEconomicTable({ quote }: PublicBudgetEconomicTableProps) {
  const hasDiscount = quote.items.some((it) => it.descuentoPct > 0);
  const hasOptionGroups = quote.items.some((it) => Boolean(it.optionGroup?.trim()));

  const groupedItems = (() => {
    if (!hasOptionGroups) return [{ group: null as string | null, items: quote.items }];
    const map = new Map<string, typeof quote.items>();
    for (const it of quote.items) {
      const key = it.optionGroup?.trim() || 'General / Común';
      const arr = map.get(key) || [];
      arr.push(it);
      map.set(key, arr);
    }
    return Array.from(map.entries()).map(([group, items]) => ({ group, items }));
  })();

  const isMultiGroup = hasOptionGroups && groupedItems.length > 1;
  const groupSummaries = isMultiGroup
    ? groupedItems.map((grp, gIdx) => {
        const rawName = grp.group || 'General / Común';
        const hasPrefix = /^[A-Z]\.\s/.test(rawName);
        const letter = hasPrefix ? rawName[0] : String.fromCharCode(65 + gIdx);
        const displayTitle = hasPrefix ? rawName : `${letter}. ${rawName}`;
        const grpSub = grp.items.reduce((a, i) => a + i.subtotal, 0);
        const grpTot = grp.items.reduce((a, i) => a + i.totalLinea, 0);
        const grpIva = grpTot - grpSub;
        return { grp, letter, displayTitle, grpSub, grpIva, grpTot };
      })
    : [];

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <h2 className="font-display text-sm font-extrabold uppercase tracking-wide text-[#071A2B]">
          Detalle Económico ({quote.currency})
        </h2>
        {quote.currency === 'ARS' && quote.exchangeRate > 1 && (
          <span className="font-mono-label text-[11px] text-[#5F717E]">
            TC Referencia: ARS {quote.exchangeRate.toLocaleString('es-AR')} / USD
          </span>
        )}
      </div>

      {isMultiGroup ? (
        <div className="space-y-5">
          <div className="avoid-break space-y-2">
            <h3 className="font-display text-xs font-extrabold uppercase tracking-wide text-[#0C3A5E]">
              Resumen Comparativo de Opciones ({quote.currency})
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {groupSummaries.map(({ grp, displayTitle, grpSub, grpIva, grpTot }, idx) => (
                <div
                  key={idx}
                  className="flex flex-col justify-between rounded-xl border border-[#0C3A5E]/30 bg-[#F3F6F8]/70 p-3.5"
                >
                  <div>
                    <div className="font-display text-xs font-extrabold uppercase text-[#0C3A5E]">
                      {displayTitle}
                    </div>
                    <div className="font-mono-label mt-0.5 text-[11px] text-[#5F717E]">
                      {grp.items.length} ítems incluidos
                    </div>
                  </div>
                  <div className="mt-3 space-y-0.5 border-t border-slate-200 pt-2 text-xs">
                    <div className="flex justify-between text-[#5F717E]">
                      <span>Neto</span>
                      <span className="font-mono-label">{formatMoney(grpSub, quote.currency)}</span>
                    </div>
                    <div className="flex justify-between text-[#5F717E]">
                      <span>IVA</span>
                      <span className="font-mono-label">{formatMoney(grpIva, quote.currency)}</span>
                    </div>
                    <div className="flex justify-between pt-1 font-bold text-[#071A2B]">
                      <span>Total Final</span>
                      <span className="font-mono-label text-sm text-[#0C3A5E]">
                        {formatMoney(grpTot, quote.currency)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {!quote.combineOptionTotals && (
              <p className="text-[11px] text-[#5F717E]">
                Alternativas independientes: el total final corresponde a la opción que elija.
              </p>
            )}
          </div>

          {groupSummaries.map(({ grp, displayTitle, grpSub, grpIva, grpTot }, gIdx) => (
            <div key={gIdx} className="space-y-1.5">
              <h3 className="font-display text-xs font-extrabold uppercase tracking-wide text-[#0C3A5E]">
                {displayTitle}
              </h3>
              <BudgetItemsTable
                items={grp.items}
                currency={quote.currency}
                hasDiscount={hasDiscount}
                groupTitle={displayTitle}
                groupSubtotal={grpSub}
                groupIva={grpIva}
                groupTotal={grpTot}
              />
            </div>
          ))}

          <div className="avoid-break space-y-1.5">
            <h3 className="font-display text-xs font-extrabold uppercase tracking-wide text-[#0C3A5E]">
              Resumen Comparativo ({quote.currency})
            </h3>
            <div className="overflow-x-auto rounded-lg border border-[#0C3A5E]/40 print:overflow-visible">
              <table className="w-full text-left text-xs print:text-[10px]">
                <thead className="bg-[#0C3A5E] text-white">
                  <tr>
                    <th className="px-3 py-2">Alternativa / Módulo</th>
                    <th className="px-3 py-2 text-right">Subtotal Neto</th>
                    <th className="px-3 py-2 text-right">IVA</th>
                    <th className="px-3 py-2 text-right">Total (IVA incl.)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {groupSummaries.map(({ displayTitle, grpSub, grpIva, grpTot }, idx) => (
                    <tr key={idx} className={idx % 2 === 1 ? 'bg-[#F3F6F8]/60' : 'bg-white'}>
                      <td className="px-3 py-2 font-medium text-[#071A2B]">{displayTitle}</td>
                      <td className="font-mono-label whitespace-nowrap px-3 py-2 text-right">
                        {formatMoney(grpSub, quote.currency)}
                      </td>
                      <td className="font-mono-label whitespace-nowrap px-3 py-2 text-right text-[#5F717E]">
                        {formatMoney(grpIva, quote.currency)}
                      </td>
                      <td className="font-mono-label whitespace-nowrap px-3 py-2 text-right font-semibold text-[#071A2B]">
                        {formatMoney(grpTot, quote.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!quote.combineOptionTotals && (
              <p className="text-[11px] text-[#5F717E]">
                Valores expresados por alternativa independiente. El total final corresponde a la
                opción seleccionada.
              </p>
            )}
          </div>
        </div>
      ) : (
        <BudgetItemsTable
          items={quote.items}
          currency={quote.currency}
          hasDiscount={hasDiscount}
          groupTitle={groupedItems[0]?.group || undefined}
        />
      )}

      {(!isMultiGroup || quote.combineOptionTotals) && (
        <div className="avoid-break flex justify-end pt-1">
          <div className="w-full max-w-xs overflow-hidden rounded-xl border border-[#0C3A5E]/30 bg-[#F3F6F8]">
            <div className="space-y-1.5 px-4 py-3 text-xs">
              <div className="flex items-center justify-between text-[#5F717E]">
                <span>Subtotal Neto</span>
                <span className="font-mono-label font-medium text-[#071A2B]">
                  {formatMoney(quote.subtotal, quote.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#5F717E]">
                <span>IVA</span>
                <span className="font-mono-label font-medium text-[#071A2B]">
                  {formatMoney(quote.totalIva, quote.currency)}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between bg-[#0C3A5E] px-4 py-3 text-white">
              <span className="font-display text-xs font-extrabold uppercase tracking-wider">
                Total ({quote.currency})
              </span>
              <span className="font-mono-label text-base font-bold">
                {formatMoney(quote.total, quote.currency)}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
