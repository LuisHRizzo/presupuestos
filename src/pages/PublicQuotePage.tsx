import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FileDown, Printer } from 'lucide-react';
import { formatDate, formatMoney } from '../lib/format';
import { downloadOfferLetterDoc } from '../lib/docExport';
import { IotekLogo } from '../components/IotekLogo';
import type { PublicQuote } from '../types';

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#071A2B]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-600">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function isTableSeparatorRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every(c => /^:?-{2,}:?$/.test(c.trim()));
}

function OfferLetterMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let tableRows: string[][] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-ul`} className="my-2 list-disc space-y-1 pl-5 text-slate-700">
        {listItems.map((li, i) => (
          <li key={i}>{renderInlineBold(li)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  const flushTable = (keyPrefix: string) => {
    if (tableRows.length === 0) return;
    const cleanRows = tableRows.filter(r => !isTableSeparatorRow(r));
    if (cleanRows.length > 0) {
      const [head, ...body] = cleanRows;
      blocks.push(
        <div key={`${keyPrefix}-tbl`} className="my-3 overflow-x-auto rounded-lg border border-slate-300">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0C3A5E] text-white">
              <tr>
                {head.map((cell, ci) => (
                  <th key={ci} className="px-3 py-2 font-semibold">
                    {renderInlineBold(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {body.map((row, ri) => (
                <tr key={ri} className={ri % 2 === 1 ? 'bg-[#F3F6F8]/60' : 'bg-white'}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3 py-2 text-slate-700">
                      {renderInlineBold(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    tableRows = [];
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) {
      flushList(`b-${idx}`);
      flushTable(`b-${idx}`);
      return;
    }

    if (line.startsWith('|') && line.endsWith('|')) {
      flushList(`b-${idx}`);
      const cells = line
        .slice(1, -1)
        .split('|')
        .map(c => c.trim());
      tableRows.push(cells);
      return;
    }

    flushTable(`b-${idx}`);

    if (line.startsWith('### ')) {
      flushList(`b-${idx}`);
      blocks.push(
        <h4 key={idx} className="mt-4 font-display text-sm font-bold text-[#0C3A5E]">
          {renderInlineBold(line.slice(4))}
        </h4>
      );
    } else if (line.startsWith('## ')) {
      flushList(`b-${idx}`);
      blocks.push(
        <h3
          key={idx}
          className="mt-5 font-display text-sm font-extrabold uppercase text-[#071A2B]"
        >
          {renderInlineBold(line.slice(3))}
        </h3>
      );
    } else if (line.startsWith('# ')) {
      flushList(`b-${idx}`);
      blocks.push(
        <h2
          key={idx}
          className="mt-2 font-display text-lg font-extrabold uppercase text-[#071A2B]"
        >
          {renderInlineBold(line.slice(2))}
        </h2>
      );
    } else if (/^[-*•]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•]\s+/, ''));
    } else {
      flushList(`b-${idx}`);
      blocks.push(
        <p key={idx} className="my-1.5 text-slate-700">
          {renderInlineBold(line)}
        </p>
      );
    }
  });

  flushList('end');
  flushTable('end');
  return <div className="space-y-1 text-[13.5px] leading-relaxed">{blocks}</div>;
}

export function PublicQuotePage() {
  const { shareToken } = useParams();
  const [quote, setQuote] = useState<PublicQuote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`/api/public/quotes/${shareToken}`);
        if (!res.ok) throw new Error('Propuesta no encontrada o vencida.');
        const data = (await res.json()) as PublicQuote;
        setQuote(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error cargando propuesta');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [shareToken]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3F6F8] text-sm text-[#5F717E]">
        Cargando propuesta técnica y comercial...
      </div>
    );
  }

  if (error || !quote) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3F6F8] p-4">
        <div className="rounded-xl bg-white p-8 text-center shadow">
          <h1 className="text-lg font-bold text-[#071A2B]">Propuesta no disponible</h1>
          <p className="mt-1 text-sm text-[#5F717E]">{error}</p>
        </div>
      </div>
    );
  }

  const p = quote.proposalData;
  const hasOfferLetter = Boolean(quote.offerLetter?.trim());
  const esIOTEC = quote.modalidad === 'IOTEC';
  const projectTitle = quote.projectName || `Propuesta ${quote.numero}`;

  const hasOptionGroups = quote.items.some(it => Boolean(it.optionGroup?.trim()));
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
    <div className="min-h-screen bg-[#F3F6F8] py-8 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-4xl items-center justify-between px-4">
        <span className="font-mono-label text-xs uppercase tracking-wider text-[#5F717E]">
          Documento Oficial • {quote.numero}
        </span>
        <div className="flex items-center gap-2">
          {quote.offerLetter && (
            <button
              onClick={() =>
                downloadOfferLetterDoc({
                  numero: quote.numero,
                  projectName: quote.projectName || undefined,
                  companyName: quote.company.companyName,
                  companyCuit: quote.company.companyCuit,
                  clientName: quote.client?.nombre,
                  currency: quote.currency,
                  items: quote.items,
                  subtotal: quote.subtotal,
                  totalIva: quote.totalIva,
                  total: quote.total,
                  offerLetter: quote.offerLetter!,
                })
              }
              className="inline-flex items-center gap-2 rounded-lg border border-[#0C3A5E] bg-white px-4 py-2 text-sm font-semibold text-[#0C3A5E] shadow-sm hover:bg-slate-50"
            >
              <FileDown className="h-4 w-4 text-[#29A8DC]" /> Descargar .doc
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#071A2B] px-4 py-2 text-sm font-semibold text-white shadow hover:bg-[#0C3A5E]"
          >
            <Printer className="h-4 w-4 text-[#29A8DC]" /> Imprimir / Guardar PDF (A4)
          </button>
        </div>
      </div>

      {/* PÁGINA 1: PORTADA OFICIAL IOTEK */}
      <section className="page-break mx-auto mb-6 flex min-h-[260mm] max-w-4xl flex-col items-center justify-center rounded-2xl bg-white px-10 py-16 text-center shadow-lg print:mb-0 print:min-h-[260mm] print:rounded-none print:shadow-none">
        <IotekLogo variant="vertical-color" />
        <div className="mt-12 font-display text-sm font-bold uppercase tracking-[0.2em] text-[#0C3A5E]">
          PROPUESTA TÉCNICA Y COMERCIAL
        </div>
        <h1 className="mt-4 max-w-2xl font-display text-3xl font-extrabold leading-tight text-[#071A2B]">
          {projectTitle}
        </h1>
        {quote.client && (
          <p className="mt-3 text-base font-medium text-[#5F717E]">
            {quote.client.nombre}
          </p>
        )}
        <div className="font-mono-label mt-16 text-xs uppercase tracking-widest text-[#5F717E]">
          {quote.numero} · {formatDate(quote.createdAt)} ·{' '}
          {esIOTEC ? 'METODOLOGÍA IOTEK' : 'VENTA RÁPIDA'}
        </div>
      </section>

      {/* PÁGINAS SIGUIENTES: CARTA OFERTA Y CUADRO ECONÓMICO */}
      <article className="mx-auto max-w-4xl space-y-6 rounded-2xl bg-white p-10 text-[13.5px] leading-relaxed text-[#071A2B] shadow-lg print:rounded-none print:p-2 print:shadow-none">
        {/* Membrete superior */}
        <header className="flex items-center justify-between border-b border-slate-200 pb-4">
          <IotekLogo variant="horizontal-color" />
          <div className="font-mono-label text-right text-[11px] uppercase tracking-wider text-[#5F717E]">
            <div>{quote.numero}</div>
            <div>{p?.lugarFecha || formatDate(quote.createdAt)}</div>
          </div>
        </header>

        {hasOfferLetter ? (
          /* MODO CARTA OFERTA IA: sin duplicar encabezado, condiciones ni firma */
          <section className="space-y-2">
            <OfferLetterMarkdown content={quote.offerLetter!} />
          </section>
        ) : (
          /* MODO PLANTILLA DETERMINÍSTICA 8 CONDICIONES */
          <>
            <div>
              <h2 className="font-display text-xl font-extrabold uppercase leading-snug text-[#071A2B]">
                {p?.tituloCarta || `CARTA OFERTA — ${projectTitle.toUpperCase()}`}
              </h2>
              <p className="mt-1 text-xs text-[#5F717E]">{p?.lugarFecha || formatDate(quote.createdAt)}</p>
            </div>

            {quote.client && (
              <div className="text-sm">
                <div className="text-slate-600">A los Señores:</div>
                <div className="font-bold text-[#071A2B]">{quote.client.nombre}</div>
                {quote.client.cuit && <div>CUIT N° {quote.client.cuit}</div>}
                {quote.client.direccion && <div>{quote.client.direccion}</div>}
              </div>
            )}

            {p?.introduccion ? (
              <div className="space-y-2">
                <p className="font-medium">De nuestra mayor consideración:</p>
                <p className="whitespace-pre-line">{p.introduccion}</p>
              </div>
            ) : (
              <p>
                Por medio de la presente, <strong>{quote.company.companyName}</strong> (CUIT{' '}
                {quote.company.companyCuit || '30-71830403-9'}) presenta la siguiente propuesta técnico-comercial
                para <strong>{projectTitle}</strong>.
              </p>
            )}

            {p && (
              <div className="space-y-5">
                <section>
                  <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
                    CONDICIÓN PRIMERA: DEFINICIONES Y ANTECEDENTES
                  </h3>
                  <p className="mt-1.5 whitespace-pre-line text-slate-700">{p.condicion1Definiciones}</p>
                </section>

                <section>
                  <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
                    CONDICIÓN SEGUNDA: OBJETO DE LA OFERTA
                  </h3>
                  <p className="mt-1.5 whitespace-pre-line text-slate-700">{p.condicion2Objeto}</p>
                </section>

                <section>
                  <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
                    CONDICIÓN TERCERA: ALCANCES OPCIONALES
                  </h3>
                  <p className="mt-1.5 whitespace-pre-line text-slate-700">{p.condicion3Opcionales}</p>
                </section>

                <section>
                  <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
                    CONDICIÓN CUARTA: DECLARACIONES DE LA OFERENTE
                  </h3>
                  <p className="mt-1.5 whitespace-pre-line text-slate-700">{p.condicion4Declaraciones}</p>
                </section>

                <section>
                  <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
                    CONDICIÓN QUINTA: FACILIDADES Y REQUISITOS A CARGO DEL CLIENTE
                  </h3>
                  <p className="mt-1.5 whitespace-pre-line text-slate-700">
                    {p.condicion5RequisitosCliente}
                  </p>
                </section>

                <section>
                  <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
                    CONDICIÓN SEXTA: PLAZOS Y MODALIDAD DE EJECUCIÓN
                  </h3>
                  <p className="mt-1.5 whitespace-pre-line text-slate-700">
                    {p.condicion6PlazosModalidad}
                  </p>
                </section>
              </div>
            )}
          </>
        )}

        {/* Cuadro Económico */}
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
              const sumLabel = groupSummaries.map(g => g.letter).join(' + ');

              return (
                <div className="space-y-5">
                  {groupSummaries.map(({ grp, displayTitle, grpSub, grpIva, grpTot }, gIdx) => (
                    <div key={gIdx} className="space-y-1.5">
                      <h4 className="font-display text-xs font-extrabold uppercase tracking-wide text-[#0C3A5E]">
                        {displayTitle}
                      </h4>
                      <div className="overflow-hidden rounded-lg border border-slate-300">
                        <table className="w-full text-left text-xs">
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
                                <tr key={`${gIdx}-${idx}`} className={idx % 2 === 1 ? 'bg-[#F3F6F8]/60' : 'bg-white'}>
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
                    <div className="overflow-hidden rounded-lg border border-[#0C3A5E]/40">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#0C3A5E] text-white">
                          <tr>
                            <th className="px-3 py-2.5">Alternativa / Módulo</th>
                            <th className="px-3 py-2.5 text-right">Importe Neto (sin IVA)</th>
                            <th className="px-3 py-2.5 text-right">IVA</th>
                            <th className="px-3 py-2.5 text-right">Importe Final (IVA incl.)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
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
            <div className="overflow-hidden rounded-lg border border-slate-300">
              <table className="w-full text-left text-xs">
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
                            <tr key={`${gIdx}-${idx}`} className={idx % 2 === 1 ? 'bg-[#F3F6F8]/60' : 'bg-white'}>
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

        {/* Condición Octava solo si no hay offerLetter */}
        {!hasOfferLetter && p?.condicion8FacturacionPago && (
          <section>
            <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
              CONDICIÓN OCTAVA: CONDICIONES DE FACTURACIÓN, FORMA DE PAGO Y VALIDEZ
            </h3>
            <p className="mt-1.5 whitespace-pre-line text-slate-700">{p.condicion8FacturacionPago}</p>
          </section>
        )}

        {/* Bloque de firma (completo en plantilla fija, solo contacto comercial en offerLetter) */}
        <footer className="border-t border-slate-200 pt-6">
          {!hasOfferLetter && (
            <p className="mb-6 text-slate-700">
              Sin otro particular, quedando a entera disposición para ampliar cualquier aspecto técnico o
              comercial que estimen necesario, saludamos a ustedes muy atentamente.
            </p>
          )}

          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            {!hasOfferLetter && (
              <div className="space-y-1 text-xs">
                <div className="font-bold text-[#071A2B]">Por {quote.company.companyName}</div>
                <div className="pt-6 text-slate-600">
                  Firma y Aclaración: _________________________________
                </div>
                <div className="text-slate-600">
                  Carácter: {p?.firmaCaracter || 'Representante Legal / Técnico'}
                </div>
                <div className="font-mono-label text-[#5F717E]">
                  CUIT: {quote.company.companyCuit || '30-71830403-9'}
                </div>
              </div>
            )}

            {quote.agente && (
              <div className="text-xs text-[#5F717E]">
                <div className="font-semibold text-[#071A2B]">Contacto Comercial</div>
                <div>{quote.agente.nombre}</div>
                <div>{quote.agente.email}</div>
              </div>
            )}
          </div>
        </footer>
      </article>
    </div>
  );
}
