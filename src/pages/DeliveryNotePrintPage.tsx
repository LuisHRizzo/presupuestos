import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileCheck2, Printer } from 'lucide-react';
import { api } from '../lib/api';
import { openDeliveryNoteAttachment } from '../lib/attachments';
import { formatDate } from '../lib/format';
import { IotekLogo } from '../components/IotekLogo';
import type { DeliveryNoteDetail } from '../types';

export function DeliveryNotePrintPage() {
  const { id, remitoId } = useParams();
  const [note, setNote] = useState<DeliveryNoteDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get<DeliveryNoteDetail>(`/api/delivery-notes/${remitoId}`);
        setNote(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error cargando remito');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [remitoId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3F6F8] text-sm text-[#5F717E]">
        Cargando remito de entrega...
      </div>
    );
  }

  if (error || !note) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3F6F8] p-4">
        <div className="rounded-xl bg-white p-8 text-center shadow">
          <h1 className="text-lg font-bold text-[#071A2B]">Remito no disponible</h1>
          <p className="mt-1 text-sm text-[#5F717E]">{error}</p>
        </div>
      </div>
    );
  }

  const totalUnits = note.items.reduce((acc, i) => acc + i.quantityDelivered, 0);

  return (
    <div className="min-h-screen bg-[#F3F6F8] py-8 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4">
        <div className="flex items-center gap-3">
          <Link
            to={`/projects/${id || note.projectId}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#071A2B] hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al proyecto
          </Link>
          <span className="font-mono-label text-xs uppercase tracking-wider text-[#5F717E]">
            Remito Oficial • {note.numero}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {note.signedAttachmentName && (
            <button
              type="button"
              onClick={() => openDeliveryNoteAttachment(note.id)}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-600 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
            >
              <FileCheck2 className="h-4 w-4" />
              Ver copia firmada
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#071A2B] px-4 py-2 text-sm font-semibold text-white shadow hover:bg-[#0C3A5E]"
          >
            <Printer className="h-4 w-4 text-[#29A8DC]" /> Imprimir / Guardar PDF (A4)
          </button>
        </div>
      </div>

      <article className="relative mx-auto max-w-4xl space-y-6 rounded-2xl bg-white p-8 text-[13px] leading-relaxed text-[#071A2B] shadow-lg print:rounded-none print:p-2 print:shadow-none sm:p-10">
        {note.status === 'ANULADO' && (
          <div className="rounded-lg border-2 border-rose-300 bg-rose-50 px-4 py-2 text-center font-display text-sm font-extrabold uppercase tracking-widest text-rose-700">
            REMITO ANULADO {note.cancelReason ? `— ${note.cancelReason}` : ''}
          </div>
        )}

        <header className="flex flex-col justify-between gap-4 border-b-2 border-[#29A8DC] pb-5 sm:flex-row sm:items-start">
          <div className="space-y-2">
            <IotekLogo variant="horizontal-color" />
            <div className="space-y-0.5 text-xs text-[#5F717E]">
              <div className="font-semibold text-[#071A2B]">{note.company.companyName}</div>
              <div>CUIT: {note.company.companyCuit}</div>
              <div>{note.company.companyAddress}</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#F3F6F8] px-4 py-3 text-left sm:min-w-[250px] sm:text-right">
            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#0C3A5E] bg-white font-display text-xs font-extrabold text-[#0C3A5E]">
                R
              </span>
              <span className="font-mono-label text-[10px] font-semibold uppercase tracking-widest text-[#29A8DC]">
                REMITO DE ENTREGA
              </span>
            </div>
            <div className="font-display mt-1 text-lg font-extrabold text-[#071A2B]">
              {note.numero}
            </div>
            <div className="font-mono-label mt-1 space-y-0.5 text-[11px] text-[#5F717E]">
              <div>Fecha de entrega: {formatDate(note.deliveryDate)}</div>
              <div className="text-[10px] font-semibold text-[#0C3A5E]">
                DOCUMENTO NO VÁLIDO COMO FACTURA
              </div>
            </div>
          </div>
        </header>

        <section className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-[#F3F6F8]/60 p-4 sm:grid-cols-2">
          <div className="space-y-1 text-xs">
            <div className="font-mono-label text-[10px] font-semibold uppercase tracking-wider text-[#5F717E]">
              Destinatario / Cliente
            </div>
            <div className="font-display text-sm font-bold text-[#071A2B]">
              {note.project.client.nombre}
            </div>
            {note.project.client.cuit && (
              <div className="font-mono-label text-[#5F717E]">CUIT: {note.project.client.cuit}</div>
            )}
            {(note.deliveryAddress || note.project.client.direccion) && (
              <div className="text-[#5F717E]">
                Domicilio de entrega: {note.deliveryAddress || note.project.client.direccion}
              </div>
            )}
          </div>

          <div className="space-y-1 text-xs">
            <div className="font-mono-label text-[10px] font-semibold uppercase tracking-wider text-[#5F717E]">
              Referencia de Obra y Recepción
            </div>
            <div className="font-display text-sm font-bold text-[#0C3A5E]">
              {note.project.code} — {note.project.name}
            </div>
            <div className="text-slate-700">
              <span className="font-semibold">Recibe:</span>{' '}
              {note.recipientName || '____________________________'}
              {note.recipientDni ? ` (DNI ${note.recipientDni})` : ''}
            </div>
            <div className="text-slate-700">
              <span className="font-semibold">Entregado por:</span>{' '}
              {note.deliveredBy || note.createdBy?.nombre || 'IOTEK SOLUCIONES S.A.'}
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
            <h2 className="font-display text-xs font-extrabold uppercase tracking-wide text-[#071A2B]">
              Detalle de Materiales Entregados
            </h2>
            <span className="font-mono-label text-[11px] text-[#5F717E]">
              {note.items.length} ítems · {totalUnits} unidades en esta entrega
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-300 print:overflow-visible">
            <table className="w-full text-left text-xs print:text-[10.5px]">
              <thead className="bg-[#0C3A5E] text-white">
                <tr>
                  <th className="px-2.5 py-2.5 text-center">Ítem</th>
                  <th className="px-3 py-2.5">Código</th>
                  <th className="px-3 py-2.5">Descripción</th>
                  <th className="px-3 py-2.5 text-center">Cant. Entregada</th>
                  <th className="px-3 py-2.5 text-center">Saldo Pendiente</th>
                  <th className="px-3 py-2.5">N° Serie / Obs.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {note.items.map((item, idx) => (
                  <tr
                    key={item.id}
                    className={`avoid-break ${idx % 2 === 1 ? 'bg-[#F3F6F8]/60' : 'bg-white'}`}
                  >
                    <td className="font-mono-label px-2.5 py-2 text-center font-semibold text-[#0C3A5E]">
                      {idx + 1}
                    </td>
                    <td className="font-mono-label px-3 py-2 text-[11px] text-[#5F717E]">
                      {item.codigo || '-'}
                    </td>
                    <td className="px-3 py-2 font-medium text-[#071A2B]">{item.descripcion}</td>
                    <td className="font-mono-label px-3 py-2 text-center font-bold text-[#071A2B]">
                      {item.quantityDelivered} {item.unidad || ''}
                    </td>
                    <td className="font-mono-label px-3 py-2 text-center">
                      {item.quantityPendingAfter === 0 ? (
                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Completo (0)
                        </span>
                      ) : (
                        <span className="font-semibold text-[#0C3A5E]">
                          {item.quantityPendingAfter} {item.unidad || ''}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-[#5F717E]">
                      {item.serialNumbers || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {note.notes && (
          <section className="avoid-break rounded-xl border border-slate-200 bg-[#F3F6F8]/60 p-3.5 text-xs">
            <div className="font-display mb-1 text-[11px] font-extrabold uppercase tracking-wide text-[#0C3A5E]">
              Observaciones
            </div>
            <p className="whitespace-pre-line text-slate-700">{note.notes}</p>
          </section>
        )}

        <footer className="avoid-break space-y-6 border-t border-slate-200 pt-6 text-xs">
          <p className="text-[11px] text-[#5F717E]">
            Se deja constancia de la entrega física de los materiales detallados precedentemente en
            las condiciones especificadas. Remito no valorizado emitido por{' '}
            {note.company.companyName}.
          </p>

          <div className="grid grid-cols-1 gap-8 pt-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-slate-200 p-4">
              <div className="font-display text-[11px] font-extrabold uppercase tracking-wide text-[#0C3A5E]">
                Entregó — {note.company.companyName}
              </div>
              <div className="pt-8 text-slate-600">
                Firma: _____________________________________
              </div>
              <div className="text-slate-600">
                Aclaración:{' '}
                {note.deliveredBy || note.createdBy?.nombre || '_________________________'}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 p-4">
              <div className="font-display text-[11px] font-extrabold uppercase tracking-wide text-[#0C3A5E]">
                Recibió Conforme — Cliente
              </div>
              <div className="pt-8 text-slate-600">
                Firma: _____________________________________
              </div>
              <div className="text-slate-600">
                Aclaración y DNI:{' '}
                {note.recipientName
                  ? `${note.recipientName}${note.recipientDni ? ` (DNI ${note.recipientDni})` : ''}`
                  : '_______________________________'}
              </div>
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}
