import { formatDate } from '../../lib/format';
import type { PublicQuote } from '../../types';
import { IotekLogo } from '../IotekLogo';

interface PublicQuoteCoverProps {
  quote: PublicQuote;
}

export function PublicQuoteCover({ quote }: PublicQuoteCoverProps) {
  const isOfferLetterDoc = quote.documentType === 'CARTA_OFERTA';
  const esIOTEC = quote.modalidad === 'IOTEC';
  const projectTitle =
    quote.projectName || `${isOfferLetterDoc ? 'Propuesta' : 'Presupuesto'} ${quote.numero}`;

  return (
    <section className="page-break mx-auto mb-6 flex min-h-[260mm] max-w-4xl flex-col items-center justify-center rounded-2xl bg-white px-10 py-16 text-center shadow-lg print:mb-0 print:min-h-[260mm] print:rounded-none print:shadow-none">
      <IotekLogo variant="vertical-color" />
      <div className="mt-8 h-1 w-20 rounded-full bg-[#29A8DC]" />
      <div className="mt-8 font-display text-sm font-bold uppercase tracking-[0.2em] text-[#0C3A5E]">
        {isOfferLetterDoc ? 'PROPUESTA TÉCNICA Y COMERCIAL' : 'PRESUPUESTO COMERCIAL'}
      </div>
      <h1 className="mt-4 max-w-2xl font-display text-3xl font-extrabold leading-tight text-[#071A2B]">
        {projectTitle}
      </h1>
      {quote.client && (
        <div className="mt-4 space-y-0.5">
          <p className="text-base font-semibold text-[#0C3A5E]">{quote.client.nombre}</p>
          {quote.client.cuit && (
            <p className="font-mono-label text-xs text-[#5F717E]">CUIT {quote.client.cuit}</p>
          )}
        </div>
      )}
      <div className="font-mono-label mt-14 space-y-1.5 text-xs uppercase tracking-widest text-[#5F717E]">
        <div>
          {quote.numero} · {formatDate(quote.createdAt)} ·{' '}
          {esIOTEC ? 'METODOLOGÍA IOTEK' : 'VENTA RÁPIDA'}
        </div>
        {quote.validUntil && (
          <div className="text-[11px] text-[#0C3A5E]">
            Válido hasta {formatDate(quote.validUntil)}
          </div>
        )}
      </div>
    </section>
  );
}
