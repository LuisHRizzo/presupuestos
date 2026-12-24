import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FileDown, Printer } from 'lucide-react';
import { formatDate } from '../lib/format';
import { downloadOfferLetterDoc } from '../lib/docExport';
import { downloadBudgetDoc } from '../lib/budgetDocExport';
import { IotekLogo } from '../components/IotekLogo';
import { OfferLetterMarkdown } from '../components/publicQuote/OfferLetterMarkdown';
import { PublicBudgetView } from '../components/publicQuote/PublicBudgetView';
import { PublicQuoteCover } from '../components/publicQuote/PublicQuoteCover';
import { PublicQuoteEconomicTable } from '../components/publicQuote/PublicQuoteEconomicTable';
import type { PublicQuote } from '../types';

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
  const isOfferLetterDoc = quote.documentType === 'CARTA_OFERTA';
  const hasOfferLetter = Boolean(quote.offerLetter?.trim());
  const projectTitle = quote.projectName || `Propuesta ${quote.numero}`;

  return (
    <div className="min-h-screen bg-[#F3F6F8] py-8 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-4xl items-center justify-between px-4">
        <span className="font-mono-label text-xs uppercase tracking-wider text-[#5F717E]">
          Documento Oficial • {quote.numero}
        </span>
        <div className="flex items-center gap-2">
          {!isOfferLetterDoc && (
            <button
              onClick={() => downloadBudgetDoc(quote)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#0C3A5E] bg-white px-4 py-2 text-sm font-semibold text-[#0C3A5E] shadow-sm hover:bg-slate-50"
            >
              <FileDown className="h-4 w-4 text-[#29A8DC]" /> Descargar .doc
            </button>
          )}
          {isOfferLetterDoc && quote.offerLetter && (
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

      <PublicQuoteCover quote={quote} />

      {!isOfferLetterDoc ? (
        <PublicBudgetView quote={quote} />
      ) : (
        <article className="mx-auto max-w-4xl space-y-6 rounded-2xl bg-white p-10 text-[13.5px] leading-relaxed text-[#071A2B] shadow-lg print:rounded-none print:p-2 print:shadow-none">
          <header className="flex items-center justify-between border-b border-slate-200 pb-4">
            <IotekLogo variant="horizontal-color" />
            <div className="font-mono-label text-right text-[11px] uppercase tracking-wider text-[#5F717E]">
              <div>{quote.numero}</div>
              <div>{p?.lugarFecha || formatDate(quote.createdAt)}</div>
            </div>
          </header>

          {hasOfferLetter ? (
            <section className="space-y-2">
              <OfferLetterMarkdown content={quote.offerLetter!} />
            </section>
          ) : (
            <>
              <div>
                <h2 className="font-display text-xl font-extrabold uppercase leading-snug text-[#071A2B]">
                  {p?.tituloCarta || `CARTA OFERTA — ${projectTitle.toUpperCase()}`}
                </h2>
                <p className="mt-1 text-xs text-[#5F717E]">
                  {p?.lugarFecha || formatDate(quote.createdAt)}
                </p>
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
                  {quote.company.companyCuit || '30-71830403-9'}) presenta la siguiente propuesta
                  técnico-comercial para <strong>{projectTitle}</strong>.
                </p>
              )}

              {p && (
                <div className="space-y-5">
                  <section>
                    <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
                      CONDICIÓN PRIMERA: DEFINICIONES Y ANTECEDENTES
                    </h3>
                    <p className="mt-1.5 whitespace-pre-line text-slate-700">
                      {p.condicion1Definiciones}
                    </p>
                  </section>
                  <section>
                    <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
                      CONDICIÓN SEGUNDA: OBJETO DE LA OFERTA
                    </h3>
                    <p className="mt-1.5 whitespace-pre-line text-slate-700">
                      {p.condicion2Objeto}
                    </p>
                  </section>
                  <section>
                    <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
                      CONDICIÓN TERCERA: ALCANCES OPCIONALES
                    </h3>
                    <p className="mt-1.5 whitespace-pre-line text-slate-700">
                      {p.condicion3Opcionales}
                    </p>
                  </section>
                  <section>
                    <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
                      CONDICIÓN CUARTA: DECLARACIONES DE LA OFERENTE
                    </h3>
                    <p className="mt-1.5 whitespace-pre-line text-slate-700">
                      {p.condicion4Declaraciones}
                    </p>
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

          <PublicQuoteEconomicTable quote={quote} hasOfferLetter={hasOfferLetter} />

          {!hasOfferLetter && p?.condicion8FacturacionPago && (
            <section>
              <h3 className="font-display text-sm font-extrabold uppercase text-[#071A2B]">
                CONDICIÓN OCTAVA: CONDICIONES DE FACTURACIÓN, FORMA DE PAGO Y VALIDEZ
              </h3>
              <p className="mt-1.5 whitespace-pre-line text-slate-700">
                {p.condicion8FacturacionPago}
              </p>
            </section>
          )}

          <footer className="border-t border-slate-200 pt-6">
            {!hasOfferLetter && (
              <p className="mb-6 text-slate-700">
                Sin otro particular, quedando a entera disposición para ampliar cualquier aspecto
                técnico o comercial que estimen necesario, saludamos a ustedes muy atentamente.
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
      )}
    </div>
  );
}
