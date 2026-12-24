import React from 'react';
import { formatMoney } from '../../lib/format';
import type { PublicQuote } from '../../types';

interface PublicQuoteEconomicTableProps {
  quote: PublicQuote;
  hasOfferLetter: boolean;
}

export function PublicQuoteEconomicTable({ quote, hasOfferLetter }: PublicQuoteEconomicTableProps) {
  const p = quote.proposalData;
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

  return (
    <section className="space-y-3 pt-2">
      <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
        {hasOfferLetter
          ? 'CUADRO ECONÓMICO ADJUNTO'
          : 'CONDICIÓN SÉPTIMA: PRECIO, VIGENCIA Y CONDICIONES ECONÓMICAS'}
      </h3>
      {!hasOfferLetter && p?.condicion7NotaEconomica && (
        <p className="whitespace-pre-line text-slate-700">{p.condicion7NotaEconomica}</p>
      )}

      {hasOptionGroups && groupedItems.length > 1 ? (
        (() => {
          const groupSummaries = groupedItems.map((grp, gIdx) => {
            const rawName = grp.group || 'General / Común';
            const hasPrefix = /^[A-Z]\.\s/.test(rawName);
            const letter = hasPrefix ? rawName[0] : String.fromCharCode(65 + gIdx);
            const displayTitle = hasPrefix ? rawName : `${letter}. ${rawName}`;
            const grpSub = grp.items.reduce((a, i) => a + i.subtotal, 0);
            const grpTot = grp.items.reduce((a, i) => a + i.totalLinea, 0);
            const grpIva = grpTot - grpSub;
            return { grp, letter, displayTitle, grpSub, grpIva, grpTot };
          });
          const nextLetter = String.fromCharCode(65 + groupSummaries.length);
          const sumLabel = groupSummaries.map((g) => g.letter).join(' + ');

          return (
            <div className="space-y-5">
              {groupSummaries.map(({ grp, displayTitle, grpSub, grpIva, grpTot }, gIdx) => (
                <div key={gIdx} className="space-y-1.5">
                  <h4 className="font-display text-xs font-extrabold uppercase tracking-wide text-[#0C3A5E]">
                    {displayTitle}
                  </h4>
                  <div className="overflow-x-auto rounded-lg border border-slate-300 print:overflow-visible">
                    <table className="w-full text-left text-xs print:text-[10.5px]">
                      <thead className="bg-[#0C3A5E] text-white">
                        <tr>
                          <th className="px-3 py-2.5">Ítem</th>
                          <th className="px-3 py-2.5">Concepto</th>
                          <th className="px-3 py-2.5 text-center">Cant.</th>
                          <th className="px-3 py-2.5 text-right">Importe Neto (sin IVA)</th>
                          <th className="px-3 py-2.5 text-right">IVA</th>
                          <th className="px-3 py-2.5 text-right">Importe Final (IVA incl.)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {grp.items.map((item, idx) => {
                          const lineIvaTotal = item.totalLinea - item.subtotal;
                          return (
                            <tr
                              key={`${gIdx}-${idx}`}
                              className={idx % 2 === 1 ? 'bg-[#F3F6F8]/60' : 'bg-white'}
                            >
                              <td className="font-mono-label px-3 py-2 font-semibold text-[#0C3A5E]">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-2">
                                <div className="font-medium text-[#071A2B]">{item.descripcion}</div>
                                <div className="font-mono-label text-[10px] text-[#5F717E]">
                                  {item.codigo}
                                  {item.marca ? ` • ${item.marca}` : ''}
                                </div>
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-center">
                                {item.cantidad} {item.unidad || ''}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right">
                                {formatMoney(item.subtotal, quote.currency)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right text-[#5F717E]">
                                {formatMoney(lineIvaTotal, quote.currency)} ({item.ivaPct}%)
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-[#071A2B]">
                                {formatMoney(item.totalLinea, quote.currency)}
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="border-t-2 border-[#0C3A5E] bg-[#F3F6F8] font-bold text-[#0C3A5E]">
                          <td colSpan={3} className="px-3 py-2 text-right text-[11px] uppercase">
                            SUBTOTAL {displayTitle}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right text-[11px]">
                            {formatMoney(grpSub, quote.currency)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right text-[11px]">
                            {formatMoney(grpIva, quote.currency)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right text-xs">
                            {formatMoney(grpTot, quote.currency)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}

              <div className="space-y-1.5 pt-1">
                <h4 className="font-display text-xs font-extrabold uppercase tracking-wide text-[#0C3A5E]">
                  {nextLetter}. RESUMEN COMPARATIVO DE INVERSIÓN ({quote.currency})
                </h4>
                <div className="overflow-x-auto rounded-lg border border-[#0C3A5E]/40 print:overflow-visible">
                  <table className="w-full text-left text-xs print:text-[10.5px]">
                    <thead className="bg-[#0C3A5E] text-white">
                      <tr>
                        <th className="px-3 py-2.5">Alternativa / Módulo</th>
                        <th className="px-3 py-2.5 text-right">Importe Neto (sin IVA)</th>
                        <th className="px-3 py-2.5 text-right">IVA</th>
                        <th className="px-3 py-2.5 text-right">Importe Final (IVA incl.)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {quote.combineOptionTotals && (
                        <tr className="bg-sky-50/80 font-bold text-[#071A2B]">
                          <td className="px-3 py-2.5">Solución Integral ({sumLabel})</td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right">
                            {formatMoney(quote.subtotal, quote.currency)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right">
                            {formatMoney(quote.totalIva, quote.currency)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right text-sm text-[#0C3A5E]">
                            {formatMoney(quote.total, quote.currency)}
                          </td>
                        </tr>
                      )}
                      {groupSummaries.map(({ displayTitle, grpSub, grpIva, grpTot }, idx) => (
                        <tr key={idx} className={idx % 2 === 1 ? 'bg-[#F3F6F8]/60' : 'bg-white'}>
                          <td className="px-3 py-2 font-medium text-[#071A2B]">{displayTitle}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            {formatMoney(grpSub, quote.currency)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right text-[#5F717E]">
                            {formatMoney(grpIva, quote.currency)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-[#071A2B]">
                            {formatMoney(grpTot, quote.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-300 print:overflow-visible">
          <table className="w-full text-left text-xs print:text-[10.5px]">
            <thead className="bg-[#0C3A5E] text-white">
              <tr>
                <th className="px-3 py-2.5">Ítem</th>
                <th className="px-3 py-2.5">Concepto</th>
                <th className="px-3 py-2.5 text-center">Cant.</th>
                <th className="px-3 py-2.5 text-right">Importe Neto (sin IVA)</th>
                <th className="px-3 py-2.5 text-right">IVA</th>
                <th className="px-3 py-2.5 text-right">Importe Final (IVA incl.)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {groupedItems.map((grp, gIdx) => {
                const grpSub = grp.items.reduce((a, i) => a + i.subtotal, 0);
                const grpTot = grp.items.reduce((a, i) => a + i.totalLinea, 0);
                const grpIva = grpTot - grpSub;
                return (
                  <React.Fragment key={gIdx}>
                    {grp.group && (
                      <tr className="bg-sky-50 font-bold text-[#0C3A5E]">
                        <td colSpan={6} className="px-3 py-2 text-xs uppercase tracking-wide">
                          {grp.group}
                        </td>
                      </tr>
                    )}
                    {grp.items.map((item, idx) => {
                      const lineIvaTotal = item.totalLinea - item.subtotal;
                      return (
                        <tr
                          key={`${gIdx}-${idx}`}
                          className={idx % 2 === 1 ? 'bg-[#F3F6F8]/60' : 'bg-white'}
                        >
                          <td className="font-mono-label px-3 py-2 font-semibold text-[#0C3A5E]">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-medium text-[#071A2B]">{item.descripcion}</div>
                            <div className="font-mono-label text-[10px] text-[#5F717E]">
                              {item.codigo}
                              {item.marca ? ` • ${item.marca}` : ''}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-center">
                            {item.cantidad} {item.unidad || ''}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            {formatMoney(item.subtotal, quote.currency)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right text-[#5F717E]">
                            {formatMoney(lineIvaTotal, quote.currency)} ({item.ivaPct}%)
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-[#071A2B]">
                            {formatMoney(item.totalLinea, quote.currency)}
                          </td>
                        </tr>
                      );
                    })}
                    {grp.group && (
                      <tr className="bg-slate-50 font-semibold text-[#0C3A5E]">
                        <td colSpan={3} className="px-3 py-1.5 text-right text-[11px]">
                          Subtotal {grp.group}:
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-right text-[11px]">
                          {formatMoney(grpSub, quote.currency)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-right text-[11px]">
                          {formatMoney(grpIva, quote.currency)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-right text-[11px]">
                          {formatMoney(grpTot, quote.currency)}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              <tr className="border-t-2 border-[#0C3A5E] bg-[#F3F6F8] font-bold text-[#071A2B]">
                <td className="px-3 py-2.5" colSpan={3}>
                  TOTAL INVERSIÓN ({quote.currency})
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right">
                  {formatMoney(quote.subtotal, quote.currency)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right">
                  {formatMoney(quote.totalIva, quote.currency)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-sm text-[#0C3A5E]">
                  {formatMoney(quote.total, quote.currency)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
