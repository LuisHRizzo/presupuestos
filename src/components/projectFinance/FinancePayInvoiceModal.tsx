import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import type { ProjectInvoice } from '../../types';

interface FinancePayInvoiceModalProps {
  invoice: ProjectInvoice | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}

export function FinancePayInvoiceModal({
  invoice,
  onClose,
  onSaved,
  onError,
}: FinancePayInvoiceModalProps) {
  const [payDate, setPayDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [payNotes, setPayNotes] = useState('');

  useEffect(() => {
    if (invoice) setPayDate(new Date().toLocaleDateString('en-CA'));
  }, [invoice]);

  if (!invoice) return null;

  const handleMarkPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.patch(`/api/invoices/${invoice.id}`, {
        status: 'PAGADA',
        paidAt: payDate || undefined,
        paymentNotes: payNotes.trim() || null,
      });
      onClose();
      setPayNotes('');
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error actualizando pago');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleMarkPaid}
        className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl"
      >
        <h3 className="text-base font-bold text-[#112240]">
          {invoice.direction === 'EMITIDA'
            ? 'Registrar Cobro de Factura'
            : 'Registrar Pago a Proveedor'}
        </h3>
        <div className="text-xs text-slate-500">
          Comprobante: {invoice.number} · {formatMoney(invoice.totalAmount, invoice.currency)}
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Fecha de {invoice.direction === 'EMITIDA' ? 'cobro' : 'pago'}
          </label>
          <input
            required
            type="date"
            value={payDate}
            onChange={(e) => setPayDate(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Observaciones (transferencia, cheque, etc.)
          </label>
          <input
            type="text"
            value={payNotes}
            onChange={(e) => setPayNotes(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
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
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Confirmar
          </button>
        </div>
      </form>
    </div>
  );
}
