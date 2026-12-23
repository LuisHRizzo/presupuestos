import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../lib/api';
import { uploadFinanceAttachment } from '../../lib/attachments';
import { INVOICE_TYPE_META } from '../../lib/format';
import { DEFAULT_VAT_ROWS, summarizeVatRows, type VatRowDraft } from '../../lib/invoiceVat';
import { InvoiceVatBreakdownInput } from './InvoiceVatBreakdownInput';
import type {
  Currency,
  InvoiceDirection,
  InvoiceType,
  ProjectInvoice,
  Supplier,
} from '../../types';

interface FinanceInvoiceModalProps {
  open: boolean;
  projectId: number;
  suppliers: Supplier[];
  defaultUsdRate: number;
  invoice?: ProjectInvoice | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}

export function FinanceInvoiceModal({
  open,
  projectId,
  suppliers,
  defaultUsdRate,
  invoice,
  onClose,
  onSaved,
  onError,
}: FinanceInvoiceModalProps) {
  const [invDir, setInvDir] = useState<InvoiceDirection>('EMITIDA');
  const [invType, setInvType] = useState<InvoiceType>('FACTURA_A');
  const [invNumber, setInvNumber] = useState('');
  const [invIssueDate, setInvIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [invDueDate, setInvDueDate] = useState('');
  const [invSupplierId, setInvSupplierId] = useState<number | ''>('');
  const [invCounterparty, setInvCounterparty] = useState('');
  const [invCurrency, setInvCurrency] = useState<Currency>('ARS');
  const [invExchangeRate, setInvExchangeRate] = useState(String(defaultUsdRate || 1200));
  const [vatRows, setVatRows] = useState<VatRowDraft[]>(DEFAULT_VAT_ROWS);
  const [invRetIva, setInvRetIva] = useState('0');
  const [invPerIva, setInvPerIva] = useState('0');
  const [invRetIibb, setInvRetIibb] = useState('0');
  const [invPerIibb, setInvPerIibb] = useState('0');
  const [invRetGan, setInvRetGan] = useState('0');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [savingInv, setSavingInv] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (invoice) {
      setInvDir(invoice.direction);
      setInvType(invoice.invoiceType);
      setInvNumber(invoice.number);
      setInvIssueDate(invoice.issueDate ? String(invoice.issueDate).slice(0, 10) : '');
      setInvDueDate(invoice.dueDate ? String(invoice.dueDate).slice(0, 10) : '');
      setInvSupplierId(invoice.supplierId ?? '');
      setInvCounterparty(invoice.counterpartyName ?? '');
      setInvCurrency(invoice.currency);
      setInvExchangeRate(String(invoice.exchangeRate || defaultUsdRate || 1200));
      setVatRows(
        Array.isArray(invoice.ivaBreakdown) && invoice.ivaBreakdown.length > 0
          ? invoice.ivaBreakdown.map((r, i) => ({
              id: `edit-${i}`,
              ratePct: String(r.ratePct),
              netAmount: String(r.netAmount),
            }))
          : [
              {
                id: 'edit-0',
                ratePct: String(invoice.ivaRatePct ?? 21),
                netAmount: String(invoice.netAmount ?? 0),
              },
            ],
      );
      setInvRetIva(String(invoice.retencionesIva ?? 0));
      setInvPerIva(String(invoice.percepcionesIva ?? 0));
      setInvRetIibb(String(invoice.retencionesIibb ?? 0));
      setInvPerIibb(String(invoice.percepcionesIibb ?? 0));
      setInvRetGan(String(invoice.retencionesGanancias ?? 0));
      setAttachmentFile(null);
      return;
    }
    setInvDir('EMITIDA');
    setInvType('FACTURA_A');
    setInvNumber('');
    setInvIssueDate(new Date().toISOString().slice(0, 10));
    setInvDueDate('');
    setInvSupplierId('');
    setInvCounterparty('');
    setInvCurrency('ARS');
    setInvExchangeRate(String(defaultUsdRate || 1200));
    setVatRows(DEFAULT_VAT_ROWS);
    setInvRetIva('0');
    setInvPerIva('0');
    setInvRetIibb('0');
    setInvPerIibb('0');
    setInvRetGan('0');
    setAttachmentFile(null);
  }, [open, invoice, defaultUsdRate]);

  if (!open) return null;

  const handleSubmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInv(true);
    onError('');
    try {
      const vatSummary = summarizeVatRows(vatRows);
      const payload = {
        direction: invDir,
        invoiceType: invType,
        number: invNumber.trim(),
        issueDate: invIssueDate || undefined,
        dueDate: invDueDate || null,
        supplierId: invDir === 'RECIBIDA' && invSupplierId ? invSupplierId : null,
        counterpartyName: invDir === 'RECIBIDA' ? invCounterparty.trim() || null : null,
        currency: invCurrency,
        exchangeRate: Number(invExchangeRate) || 1200,
        netAmount: vatSummary.netAmount,
        ivaRatePct: vatSummary.effectiveRatePct,
        ivaAmount: vatSummary.ivaAmount,
        ivaBreakdown: vatSummary.breakdown,
        retencionesIva: Number(invRetIva) || 0,
        percepcionesIva: Number(invPerIva) || 0,
        retencionesIibb: Number(invRetIibb) || 0,
        percepcionesIibb: Number(invPerIibb) || 0,
        retencionesGanancias: Number(invRetGan) || 0,
      };
      const saved = invoice
        ? await api.patch<ProjectInvoice>(`/api/invoices/${invoice.id}`, payload)
        : await api.post<ProjectInvoice>(`/api/projects/${projectId}/invoices`, {
            ...payload,
            notes: null,
          });
      if (attachmentFile) {
        await uploadFinanceAttachment('invoices', saved.id, attachmentFile);
      }
      onClose();
      await onSaved();
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : invoice
            ? 'Error actualizando factura'
            : 'Error registrando factura',
      );
    } finally {
      setSavingInv(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-lg font-bold text-[#112240]">
            {invoice ? `Editar Factura ${invoice.number}` : 'Registrar Factura'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmitInvoice} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Dirección</label>
              <select
                value={invDir}
                onChange={(e) => setInvDir(e.target.value as InvoiceDirection)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="EMITIDA">Emitida (Venta)</option>
                <option value="RECIBIDA">Recibida (Compra)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Tipo</label>
              <select
                value={invType}
                onChange={(e) => setInvType(e.target.value as InvoiceType)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {Object.entries(INVOICE_TYPE_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Número *</label>
              <input
                required
                type="text"
                value={invNumber}
                onChange={(e) => setInvNumber(e.target.value)}
                placeholder="0001-00001234"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {invDir === 'RECIBIDA' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Proveedor</label>
                <select
                  value={invSupplierId}
                  onChange={(e) => setInvSupplierId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Otro / No listado</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Razón social (si no está listado)
                </label>
                <input
                  type="text"
                  value={invCounterparty}
                  onChange={(e) => setInvCounterparty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Emisión</label>
              <input
                type="date"
                value={invIssueDate}
                onChange={(e) => setInvIssueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Vencimiento</label>
              <input
                type="date"
                value={invDueDate}
                onChange={(e) => setInvDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Moneda</label>
              <select
                value={invCurrency}
                onChange={(e) => setInvCurrency(e.target.value as Currency)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
              >
                <option value="ARS">ARS</option>
                <option value="USD">USD</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">TC (ARS)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={invExchangeRate}
                onChange={(e) => setInvExchangeRate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
              />
            </div>
          </div>

          <InvoiceVatBreakdownInput rows={vatRows} currency={invCurrency} onChange={setVatRows} />

          <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-5">
            <div>
              <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                Ret. IVA
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={invRetIva}
                onChange={(e) => setInvRetIva(e.target.value)}
                className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                Per. IVA
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={invPerIva}
                onChange={(e) => setInvPerIva(e.target.value)}
                className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                Ret. IIBB
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={invRetIibb}
                onChange={(e) => setInvRetIibb(e.target.value)}
                className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                Per. IIBB
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={invPerIibb}
                onChange={(e) => setInvPerIibb(e.target.value)}
                className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                Ret. Gan.
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={invRetGan}
                onChange={(e) => setInvRetGan(e.target.value)}
                className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Comprobante PDF / Imagen (opcional)
            </label>
            <input
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-slate-700"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingInv}
              className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4]"
            >
              {savingInv ? 'Guardando...' : invoice ? 'Guardar cambios' : 'Registrar Factura'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
