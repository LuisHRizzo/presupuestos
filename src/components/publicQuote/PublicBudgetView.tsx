import { formatDate } from '../../lib/format';
import type { PublicQuote } from '../../types';
import { IotekLogo } from '../IotekLogo';
import { PublicBudgetEconomicTable } from './PublicBudgetEconomicTable';

interface PublicBudgetViewProps {
  quote: PublicQuote;
}

function renderFormattedText(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2 text-xs leading-relaxed text-slate-700">
      {lines.map((line, idx) => {
        if (line.startsWith('### ')) {
          return (
            <h4
              key={idx}
              className="font-display pt-2 text-xs font-extrabold uppercase tracking-wide text-[#0C3A5E] first:pt-0"
            >
              {line.slice(4)}
            </h4>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#29A8DC]" />
              <span>{line.replace(/^[-*•]\s+/, '')}</span>
            </div>
          );
        }
        return <p key={idx}>{line}</p>;
      })}
    </div>
  );
}

export function PublicBudgetView({ quote }: PublicBudgetViewProps) {
  const esIOTEC = quote.modalidad === 'IOTEC';
  const projectTitle = quote.projectName || `Presupuesto ${quote.numero}`;
  const defaultWarranty = esIOTEC
    ? 'Metodología IOTEK: garantía integral de instalación, configuración, puesta en marcha y soporte técnico.'
    : 'Venta Rápida (solo suministro): garantía oficial del fabricante sobre equipamiento. Sin soporte integral en obra.';

  const fullWidthSections = [
    { title: 'Resumen del Proyecto', value: quote.projectDescription },
    { title: 'Objetivos', value: quote.objectives },
    { title: 'Qué vamos a hacer — Solución Propuesta', value: quote.solution },
  ].filter((sec) => Boolean(sec.value?.trim()));

  const scopeSections = [
    { title: 'Alcances Incluidos', value: quote.scope },
    { title: 'Fuera de Alcances / Exclusiones', value: quote.outOfScope },
  ].filter((sec) => Boolean(sec.value?.trim()));

  return (
    <article className="mx-auto max-w-4xl space-y-6 rounded-2xl bg-white p-8 text-[13px] leading-relaxed text-[#071A2B] shadow-lg print:rounded-none print:p-2 print:shadow-none sm:p-10">
      <header className="flex flex-col justify-between gap-4 border-b-2 border-[#29A8DC] pb-5 sm:flex-row sm:items-start">
        <div className="space-y-2">
          <IotekLogo variant="horizontal-color" />
          <div className="space-y-0.5 text-xs text-[#5F717E]">
            <div className="font-semibold text-[#071A2B]">{quote.company.companyName}</div>
            <div>CUIT: {quote.company.companyCuit || '30-71830403-9'}</div>
            {quote.company.companyAddress && <div>{quote.company.companyAddress}</div>}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-[#F3F6F8] px-4 py-3 text-left sm:min-w-[220px] sm:text-right">
          <div className="font-mono-label text-[10px] font-semibold uppercase tracking-widest text-[#29A8DC]">
            PRESUPUESTO COMERCIAL
          </div>
          <div className="font-display text-lg font-extrabold text-[#071A2B]">{quote.numero}</div>
          <div className="font-mono-label mt-1 space-y-0.5 text-[11px] text-[#5F717E]">
            <div>Emisión: {formatDate(quote.createdAt)}</div>
            {quote.validUntil && <div>Válido hasta: {formatDate(quote.validUntil)}</div>}
            <div>Moneda: {quote.currency}</div>
          </div>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-[#F3F6F8]/60 p-4 sm:grid-cols-2">
        <div className="space-y-1">
          <div className="font-mono-label text-[10px] font-semibold uppercase tracking-wider text-[#5F717E]">
            Cliente
          </div>
          {quote.client ? (
            <>
              <div className="font-display text-sm font-bold text-[#071A2B]">
                {quote.client.nombre}
              </div>
              {quote.client.cuit && (
                <div className="font-mono-label text-xs text-[#5F717E]">
                  CUIT: {quote.client.cuit}
                </div>
              )}
              {quote.client.direccion && (
                <div className="text-xs text-[#5F717E]">{quote.client.direccion}</div>
              )}
              {(quote.client.telefono || quote.client.email) && (
                <div className="text-xs text-[#5F717E]">
                  {[quote.client.telefono, quote.client.email].filter(Boolean).join(' • ')}
                </div>
              )}
            </>
          ) : (
            <div className="text-xs text-[#5F717E]">Consumidor Final / A confirmar</div>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="font-mono-label text-[10px] font-semibold uppercase tracking-wider text-[#5F717E]">
            Referencia del Trabajo
          </div>
          <div className="font-display text-sm font-bold text-[#0C3A5E]">{projectTitle}</div>
          <div>
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                esIOTEC
                  ? 'bg-[#29A8DC]/15 text-[#0C3A5E]'
                  : 'border border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {esIOTEC ? 'Metodología IOTEK (Integral)' : 'Venta Rápida (Solo suministro)'}
            </span>
          </div>
        </div>
      </section>

      {fullWidthSections.length > 0 && (
        <section className="space-y-4">
          {fullWidthSections.map((sec) => (
            <div
              key={sec.title}
              className="avoid-break rounded-xl border border-slate-200 bg-white p-4"
            >
              <h3 className="font-display mb-2 border-b border-slate-100 pb-1.5 text-xs font-extrabold uppercase tracking-wide text-[#0C3A5E]">
                {sec.title}
              </h3>
              {renderFormattedText(sec.value!)}
            </div>
          ))}
        </section>
      )}

      {scopeSections.length > 0 && (
        <section
          className={`grid grid-cols-1 gap-4 ${scopeSections.length > 1 ? 'sm:grid-cols-2' : ''}`}
        >
          {scopeSections.map((sec) => (
            <div
              key={sec.title}
              className="avoid-break rounded-xl border border-slate-200 bg-white p-4"
            >
              <h3 className="font-display mb-2 border-b border-slate-100 pb-1.5 text-xs font-extrabold uppercase tracking-wide text-[#0C3A5E]">
                {sec.title}
              </h3>
              {renderFormattedText(sec.value!)}
            </div>
          ))}
        </section>
      )}

      <PublicBudgetEconomicTable quote={quote} />

      <section className="avoid-break space-y-3 rounded-xl border border-slate-200 bg-[#F3F6F8]/60 p-4">
        <h2 className="font-display text-xs font-extrabold uppercase tracking-wide text-[#0C3A5E]">
          Condiciones Comerciales
        </h2>
        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <div>
            <span className="font-semibold text-[#071A2B]">Forma de pago: </span>
            <span className="text-slate-700">
              {quote.paymentTerms?.trim() || 'A convenir según confirmación.'}
            </span>
          </div>
          <div>
            <span className="font-semibold text-[#071A2B]">Plazo de entrega / ejecución: </span>
            <span className="text-slate-700">
              {quote.deliveryTime?.trim() || 'A coordinar al confirmar la orden.'}
            </span>
          </div>
          <div>
            <span className="font-semibold text-[#071A2B]">Validez del presupuesto: </span>
            <span className="text-slate-700">
              {quote.validUntil ? `Hasta el ${formatDate(quote.validUntil)}.` : '15 días corridos.'}
            </span>
          </div>
          <div>
            <span className="font-semibold text-[#071A2B]">Garantía y soporte: </span>
            <span className="text-slate-700">{quote.warrantyTerms?.trim() || defaultWarranty}</span>
          </div>
        </div>
        {quote.notes?.trim() && (
          <div className="border-t border-slate-200 pt-2 text-xs text-slate-700">
            <span className="font-semibold text-[#071A2B]">Observaciones: </span>
            <span className="whitespace-pre-line">{quote.notes}</span>
          </div>
        )}
      </section>

      <footer className="avoid-break flex flex-col justify-between gap-4 border-t border-slate-200 pt-4 text-xs text-[#5F717E] sm:flex-row sm:items-end">
        <p className="max-w-lg text-[11px]">
          Los precios y plazos están sujetos a disponibilidad de stock de distribuidores al momento
          de la confirmación efectiva del pedido.
        </p>
        {quote.agente && (
          <div className="text-left sm:text-right">
            <div className="font-semibold text-[#071A2B]">Contacto Comercial</div>
            <div>{quote.agente.nombre}</div>
            <div>{quote.agente.email}</div>
          </div>
        )}
      </footer>
    </article>
  );
}
