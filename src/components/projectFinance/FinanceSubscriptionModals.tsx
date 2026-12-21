import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../lib/api';
import { INVOICE_TYPE_META, SUBSCRIPTION_FREQUENCY_META } from '../../lib/format';
import type {
  Currency,
  InvoiceType,
  SubscriptionAdjustment,
  SubscriptionFrequency,
  SubscriptionPeriod,
} from '../../types';

interface FinanceNewSubscriptionModalProps {
  open: boolean;
  projectId: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}

export function FinanceNewSubscriptionModal({
  open,
  projectId,
  onClose,
  onSaved,
  onError,
}: FinanceNewSubscriptionModalProps) {
  const [subName, setSubName] = useState('Abono Mensual de Soporte');
  const [subFreq, setSubFreq] = useState<SubscriptionFrequency>('MENSUAL');
  const [subCurrency, setSubCurrency] = useState<Currency>('USD');
  const [subBaseAmount, setSubBaseAmount] = useState('');
  const [subAdj, setSubAdj] = useState<SubscriptionAdjustment>('USD_TC');
  const [subStartDate, setSubStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [subPeriods, setSubPeriods] = useState('12');
  const [savingSub, setSavingSub] = useState(false);

  if (!open) return null;

  const handleCreateSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSub(true);
    try {
      await api.post(`/api/projects/${projectId}/subscriptions`, {
        name: subName.trim(),
        frequency: subFreq,
        currency: subCurrency,
        baseAmount: Number(subBaseAmount),
        ivaRatePct: 21,
        adjustmentType: subAdj,
        startDate: subStartDate || undefined,
        totalPeriods: Number(subPeriods) || 12,
      });
      onClose();
      setSubBaseAmount('');
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error creando abono');
    } finally {
      setSavingSub(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleCreateSubscription}
        className="w-full max-w-lg space-y-3 rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="text-lg font-bold text-[#112240]">Configurar Abono / Prorrateo</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Nombre *</label>
          <input
            required
            type="text"
            value={subName}
            onChange={(e) => setSubName(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Frecuencia</label>
            <select
              value={subFreq}
              onChange={(e) => setSubFreq(e.target.value as SubscriptionFrequency)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {Object.entries(SUBSCRIPTION_FREQUENCY_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Moneda</label>
            <select
              value={subCurrency}
              onChange={(e) => setSubCurrency(e.target.value as Currency)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="USD">USD</option>
              <option value="ARS">ARS</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Monto Neto Base *
            </label>
            <input
              required
              type="number"
              min="1"
              step="0.01"
              value={subBaseAmount}
              onChange={(e) => setSubBaseAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Ajuste</label>
            <select
              value={subAdj}
              onChange={(e) => setSubAdj(e.target.value as SubscriptionAdjustment)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="USD_TC">Dólar (TC al facturar)</option>
              <option value="IPC_PCT">ARS con ajuste IPC</option>
              <option value="NONE">Monto fijo</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Inicio</label>
            <input
              type="date"
              value={subStartDate}
              onChange={(e) => setSubStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Períodos</label>
            <input
              type="number"
              min="1"
              max="60"
              value={subPeriods}
              onChange={(e) => setSubPeriods(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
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
            disabled={savingSub}
            className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4]"
          >
            {savingSub ? 'Generando...' : 'Generar Cronograma'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface FinanceBillPeriodModalProps {
  billPeriod: { period: SubscriptionPeriod; currency: Currency } | null;
  defaultUsdRate: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}

export function FinanceBillPeriodModal({
  billPeriod,
  defaultUsdRate,
  onClose,
  onSaved,
  onError,
}: FinanceBillPeriodModalProps) {
  const [billInvNumber, setBillInvNumber] = useState('');
  const [billInvType, setBillInvType] = useState<InvoiceType>('FACTURA_A');
  const [billRate, setBillRate] = useState(String(defaultUsdRate || 1200));
  const [billAdjPct, setBillAdjPct] = useState('0');
  const [billInArs, setBillInArs] = useState(true);
  const [savingBill, setSavingBill] = useState(false);

  useEffect(() => {
    setBillRate(String(defaultUsdRate || 1200));
  }, [defaultUsdRate]);

  useEffect(() => {
    if (billPeriod) setBillInArs(billPeriod.currency === 'USD');
  }, [billPeriod]);

  if (!billPeriod) return null;

  const handleBillPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBill(true);
    try {
      await api.post(`/api/subscription-periods/${billPeriod.period.id}/invoice`, {
        invoiceNumber: billInvNumber.trim(),
        invoiceType: billInvType,
        exchangeRate: Number(billRate) || 1200,
        adjustmentPct: Number(billAdjPct) || 0,
        billInArs: billPeriod.currency === 'USD' ? billInArs : false,
      });
      onClose();
      setBillInvNumber('');
      setBillAdjPct('0');
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error facturando período');
    } finally {
      setSavingBill(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleBillPeriod}
        className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl"
      >
        <h3 className="text-base font-bold text-[#112240]">
          Facturar Período #{billPeriod.period.periodNumber} ({billPeriod.period.periodLabel})
        </h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Tipo</label>
            <select
              value={billInvType}
              onChange={(e) => setBillInvType(e.target.value as InvoiceType)}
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
            <label className="mb-1 block text-xs font-semibold text-slate-600">N° Factura *</label>
            <input
              required
              type="text"
              value={billInvNumber}
              onChange={(e) => setBillInvNumber(e.target.value)}
              placeholder="0001-00001235"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              TC del día (ARS)
            </label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={billRate}
              onChange={(e) => setBillRate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Ajuste IPC / %
            </label>
            <input
              type="number"
              step="0.1"
              value={billAdjPct}
              onChange={(e) => setBillAdjPct(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {billPeriod.currency === 'USD' && (
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={billInArs}
              onChange={(e) => setBillInArs(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Pesificar factura a ARS al tipo de cambio indicado
          </label>
        )}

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
            disabled={savingBill}
            className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4]"
          >
            {savingBill ? 'Emitiendo...' : 'Emitir Factura'}
          </button>
        </div>
      </form>
    </div>
  );
}
