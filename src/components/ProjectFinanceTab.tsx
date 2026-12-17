import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Plus,
  Receipt,
  Repeat,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { FinanceEntryWizardModal } from './wizards/FinanceEntryWizardModal';
import { SecurityConfirmModal } from './SecurityConfirmModal';
import {
  EXPENSE_CATEGORY_META,
  INVOICE_STATUS_META,
  INVOICE_TYPE_META,
  SUBSCRIPTION_FREQUENCY_META,
  SUBSCRIPTION_PERIOD_STATUS_META,
  formatDate,
  formatMoney,
} from '../lib/format';
import type {
  Currency,
  ExpenseCategory,
  InvoiceDirection,
  InvoiceType,
  ProjectFinanceResponse,
  ProjectInvoice,
  SubscriptionAdjustment,
  SubscriptionFrequency,
  SubscriptionPeriod,
  Supplier,
} from '../types';

interface Props {
  projectId: number;
  suppliers: Supplier[];
  onRatesUpdated?: () => void;
}

export function ProjectFinanceTab({ projectId, suppliers, onRatesUpdated }: Props) {
  const [data, setData] = useState<ProjectFinanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [displayCurrency, setDisplayCurrency] = useState<Currency>('ARS');
  const [subTab, setSubTab] = useState<'invoices' | 'expenses' | 'subscriptions'>('invoices');
  const [dirFilter, setDirFilter] = useState<'' | InvoiceDirection>('');

  // Tasas editables del proyecto
  const [iibbRate, setIibbRate] = useState('3.5');
  const [gananciasRate, setGananciasRate] = useState('30');
  const [savingRates, setSavingRates] = useState(false);

  // Modal Nueva Factura
  const [showInvModal, setShowInvModal] = useState(false);
  const [showEntryWizard, setShowEntryWizard] = useState(false);
  const [deleteInvTarget, setDeleteInvTarget] = useState<ProjectInvoice | null>(null);
  const [deletingInv, setDeletingInv] = useState(false);
  const [deleteInvError, setDeleteInvError] = useState('');
  const [invDir, setInvDir] = useState<InvoiceDirection>('EMITIDA');
  const [invType, setInvType] = useState<InvoiceType>('FACTURA_A');
  const [invNumber, setInvNumber] = useState('');
  const [invIssueDate, setInvIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [invDueDate, setInvDueDate] = useState('');
  const [invSupplierId, setInvSupplierId] = useState<number | ''>('');
  const [invCounterparty, setInvCounterparty] = useState('');
  const [invCurrency, setInvCurrency] = useState<Currency>('ARS');
  const [invExchangeRate, setInvExchangeRate] = useState('1200');
  const [invNet, setInvNet] = useState('');
  const [invIvaPct, setInvIvaPct] = useState('21');
  const [invRetIva, setInvRetIva] = useState('0');
  const [invPerIva, setInvPerIva] = useState('0');
  const [invRetIibb, setInvRetIibb] = useState('0');
  const [invPerIibb, setInvPerIibb] = useState('0');
  const [invRetGan, setInvRetGan] = useState('0');
  const [invNotes, setInvNotes] = useState('');
  const [savingInv, setSavingInv] = useState(false);

  // Modal Marcar Pagada / Cobrada
  const [payModalInvoice, setPayModalInvoice] = useState<ProjectInvoice | null>(null);
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payNotes, setPayNotes] = useState('');

  // Form Gasto sin factura
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('VIATICOS');
  const [expDesc, setExpDesc] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expCurrency, setExpCurrency] = useState<Currency>('ARS');
  const [expRate, setExpRate] = useState('1200');
  const [expAmount, setExpAmount] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  // Modal Nuevo Abono
  const [showSubModal, setShowSubModal] = useState(false);
  const [subName, setSubName] = useState('Abono Mensual de Soporte');
  const [subFreq, setSubFreq] = useState<SubscriptionFrequency>('MENSUAL');
  const [subCurrency, setSubCurrency] = useState<Currency>('USD');
  const [subBaseAmount, setSubBaseAmount] = useState('');
  const [subIvaPct, setSubIvaPct] = useState('21');
  const [subAdj, setSubAdj] = useState<SubscriptionAdjustment>('USD_TC');
  const [subStartDate, setSubStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [subPeriods, setSubPeriods] = useState('12');
  const [savingSub, setSavingSub] = useState(false);

  // Modal Facturar Período de Abono
  const [billPeriod, setBillPeriod] = useState<{
    period: SubscriptionPeriod;
    currency: Currency;
  } | null>(null);
  const [billInvNumber, setBillInvNumber] = useState('');
  const [billInvType, setBillInvType] = useState<InvoiceType>('FACTURA_A');
  const [billRate, setBillRate] = useState('1200');
  const [billAdjPct, setBillAdjPct] = useState('0');
  const [billInArs, setBillInArs] = useState(true);
  const [savingBill, setSavingBill] = useState(false);

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<ProjectFinanceResponse>(`/api/projects/${projectId}/finance`);
      setData(res);
      setIibbRate(String(res.project.iibbRatePct ?? 3.5));
      setGananciasRate(String(res.project.gananciasRatePct ?? 30));
      setInvExchangeRate(String(res.defaultUsdRate ?? 1200));
      setExpRate(String(res.defaultUsdRate ?? 1200));
      setBillRate(String(res.defaultUsdRate ?? 1200));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando contabilidad');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRates(true);
    try {
      await api.patch(`/api/projects/${projectId}`, {
        iibbRatePct: Number(iibbRate) || 0,
        gananciasRatePct: Number(gananciasRate) || 0,
      });
      await loadFinance();
      onRatesUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando alícuotas');
    } finally {
      setSavingRates(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInv(true);
    setError('');
    try {
      await api.post(`/api/projects/${projectId}/invoices`, {
        direction: invDir,
        invoiceType: invType,
        number: invNumber.trim(),
        issueDate: invIssueDate || undefined,
        dueDate: invDueDate || null,
        supplierId: invDir === 'RECIBIDA' && invSupplierId ? invSupplierId : null,
        counterpartyName: invCounterparty.trim() || null,
        currency: invCurrency,
        exchangeRate: Number(invExchangeRate) || 1200,
        netAmount: Number(invNet) || 0,
        ivaRatePct: Number(invIvaPct) || 0,
        retencionesIva: Number(invRetIva) || 0,
        percepcionesIva: Number(invPerIva) || 0,
        retencionesIibb: Number(invRetIibb) || 0,
        percepcionesIibb: Number(invPerIibb) || 0,
        retencionesGanancias: Number(invRetGan) || 0,
        notes: invNotes.trim() || null,
      });
      setShowInvModal(false);
      setInvNumber('');
      setInvNet('');
      setInvCounterparty('');
      setInvNotes('');
      await loadFinance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error registrando factura');
    } finally {
      setSavingInv(false);
    }
  };

  const handleMarkPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalInvoice) return;
    try {
      await api.patch(`/api/invoices/${payModalInvoice.id}`, {
        status: 'PAGADA',
        paidAt: payDate || undefined,
        paymentNotes: payNotes.trim() || null,
      });
      setPayModalInvoice(null);
      setPayNotes('');
      await loadFinance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando pago');
    }
  };

  const handleDeleteInvoice = (inv: ProjectInvoice) => {
    setDeleteInvError('');
    setDeleteInvTarget(inv);
  };

  const confirmDeleteInvoice = async ({
    currentPassword,
    justification,
  }: {
    currentPassword: string;
    justification: string;
  }) => {
    if (!deleteInvTarget) return;
    setDeletingInv(true);
    setDeleteInvError('');
    try {
      await api.delete(`/api/invoices/${deleteInvTarget.id}`, { currentPassword, justification });
      setDeleteInvTarget(null);
      await loadFinance();
    } catch (err) {
      setDeleteInvError(err instanceof Error ? err.message : 'Error eliminando factura');
    } finally {
      setDeletingInv(false);
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expDesc.trim() || !expAmount) return;
    setSavingExp(true);
    try {
      await api.post(`/api/projects/${projectId}/expenses`, {
        category: expCategory,
        description: expDesc.trim(),
        date: expDate || undefined,
        currency: expCurrency,
        exchangeRate: Number(expRate) || 1200,
        amount: Number(expAmount),
      });
      setExpDesc('');
      setExpAmount('');
      await loadFinance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error registrando gasto');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    try {
      await api.delete(`/api/expenses/${id}`);
      await loadFinance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando gasto');
    }
  };

  const handleCreateSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSub(true);
    try {
      await api.post(`/api/projects/${projectId}/subscriptions`, {
        name: subName.trim(),
        frequency: subFreq,
        currency: subCurrency,
        baseAmount: Number(subBaseAmount),
        ivaRatePct: Number(subIvaPct) || 21,
        adjustmentType: subAdj,
        startDate: subStartDate || undefined,
        totalPeriods: Number(subPeriods) || 12,
      });
      setShowSubModal(false);
      setSubBaseAmount('');
      await loadFinance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando abono');
    } finally {
      setSavingSub(false);
    }
  };

  const handleDeleteSubscription = async (id: number) => {
    if (!window.confirm('¿Eliminar este abono y sus períodos pendientes?')) return;
    try {
      await api.delete(`/api/subscriptions/${id}`);
      await loadFinance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando abono');
    }
  };

  const handleBillPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billPeriod) return;
    setSavingBill(true);
    try {
      await api.post(`/api/subscription-periods/${billPeriod.period.id}/invoice`, {
        invoiceNumber: billInvNumber.trim(),
        invoiceType: billInvType,
        exchangeRate: Number(billRate) || 1200,
        adjustmentPct: Number(billAdjPct) || 0,
        billInArs: billPeriod.currency === 'USD' ? billInArs : false,
      });
      setBillPeriod(null);
      setBillInvNumber('');
      setBillAdjPct('0');
      await loadFinance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error facturando período');
    } finally {
      setSavingBill(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Cargando análisis contable...
      </div>
    );
  }

  if (!data) return null;

  const summary = displayCurrency === 'ARS' ? data.summaryArs : data.summaryUsd;
  const filteredInvoices = dirFilter
    ? data.invoices.filter((i) => i.direction === dirFilter)
    : data.invoices;

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Barra superior: Moneda de análisis + Alícuotas editables */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Ver análisis en:</span>
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5">
            {(['ARS', 'USD'] as Currency[]).map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => setDisplayCurrency(curr)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  displayCurrency === curr
                    ? 'bg-[#112240] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {curr}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-400">
            TC ref: ${data.defaultUsdRate}
          </span>
        </div>

        <form onSubmit={handleSaveRates} className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            IIBB (%)
            <input
              type="number"
              min="0"
              max="20"
              step="0.1"
              value={iibbRate}
              onChange={(e) => setIibbRate(e.target.value)}
              className="w-16 rounded border border-slate-200 px-2 py-1 text-xs"
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            Ganancias est. (%)
            <input
              type="number"
              min="0"
              max="60"
              step="0.5"
              value={gananciasRate}
              onChange={(e) => setGananciasRate(e.target.value)}
              className="w-16 rounded border border-slate-200 px-2 py-1 text-xs"
            />
          </label>
          <button
            type="submit"
            disabled={savingRates}
            className="rounded-lg bg-[#112240] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1a3461]"
          >
            {savingRates ? '...' : 'Aplicar tasas'}
          </button>
          <button
            type="button"
            onClick={() => setShowEntryWizard(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
          >
            <Plus className="h-3.5 w-3.5" />
            Registro guiado
          </button>
        </form>
      </div>

      {/* P&L e Impuestos */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Facturado Neto (Ventas)</div>
          <div className="mt-1 text-xl font-bold text-[#112240]">
            {formatMoney(summary.invoicedNet, displayCurrency)}
          </div>
          <div className="mt-1 space-y-0.5 text-xs text-slate-500">
            <div>Cobrado c/IVA: {formatMoney(summary.collectedTotal, displayCurrency)}</div>
            <div>Presupuestado: {formatMoney(summary.budgetAmount, displayCurrency)}</div>
            {summary.accruedSubscriptionsNet > 0 && (
              <div className="text-sky-700">
                Abono devengado: {formatMoney(summary.accruedSubscriptionsNet, displayCurrency)}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Egresos del Proyecto</div>
          <div className="mt-1 text-xl font-bold text-[#112240]">
            {formatMoney(summary.purchasesNet + summary.informalExpenses, displayCurrency)}
          </div>
          <div className="mt-1 space-y-0.5 text-xs text-slate-500">
            <div>Compras c/Factura (neto): {formatMoney(summary.purchasesNet, displayCurrency)}</div>
            <div className="text-amber-700">
              Gastos sin Factura: {formatMoney(summary.informalExpenses, displayCurrency)}
            </div>
            <div>Pagado a prov.: {formatMoney(summary.paidToSuppliersTotal, displayCurrency)}</div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Análisis de Impuestos</div>
          <div className="mt-1 text-xl font-bold text-rose-700">
            {formatMoney(
              Math.max(0, summary.ivaBalance) + summary.iibbNetPayable + summary.gananciasNetPayable,
              displayCurrency,
            )}
          </div>
          <div className="mt-1 space-y-0.5 text-xs text-slate-500">
            <div>
              IVA ({summary.ivaBalance >= 0 ? 'a pagar' : 'a favor'}):{' '}
              <span className="font-semibold text-[#112240]">
                {formatMoney(summary.ivaBalance, displayCurrency)}
              </span>
            </div>
            <div>
              IIBB ({summary.iibbRatePct}%): {formatMoney(summary.iibbNetPayable, displayCurrency)}
            </div>
            <div>
              Ganancias est. ({summary.gananciasRatePct}%):{' '}
              {formatMoney(summary.gananciasNetPayable, displayCurrency)}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Resultado Neto Real</div>
          <div
            className={`mt-1 text-xl font-bold ${
              summary.realNetResult >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {formatMoney(summary.realNetResult, displayCurrency)}
          </div>
          <div className="mt-1 space-y-0.5 text-xs text-slate-500">
            <div>Margen real: {summary.realMarginPct}%</div>
            <div>Resultado fiscal: {formatMoney(summary.fiscalNetResult, displayCurrency)}</div>
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('invoices')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              subTab === 'invoices'
                ? 'bg-[#112240] text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Receipt className="h-3.5 w-3.5" />
            Facturas ({data.invoices.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              subTab === 'expenses'
                ? 'bg-[#112240] text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Wallet className="h-3.5 w-3.5" />
            Gastos sin Factura ({data.expenses.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('subscriptions')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              subTab === 'subscriptions'
                ? 'bg-[#112240] text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
            Abonos & Prorrateo ({data.subscriptions.length})
          </button>
        </div>

        {subTab === 'invoices' && (
          <div className="flex items-center gap-2">
            <select
              value={dirFilter}
              onChange={(e) => setDirFilter(e.target.value as '' | InvoiceDirection)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">Emitidas + Recibidas</option>
              <option value="EMITIDA">Solo Emitidas (Ventas)</option>
              <option value="RECIBIDA">Solo Recibidas (Compras)</option>
            </select>
            <button
              type="button"
              onClick={() => setShowInvModal(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
            >
              <Plus className="h-3.5 w-3.5" />
              Cargar Factura
            </button>
          </div>
        )}

        {subTab === 'subscriptions' && (
          <button
            type="button"
            onClick={() => setShowSubModal(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo Abono
          </button>
        )}
      </div>

      {/* Subtab 1: Facturas */}
      {subTab === 'invoices' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Tipo / N°</th>
                  <th className="px-4 py-3">Dirección / Contraparte</th>
                  <th className="px-4 py-3 text-right">Neto</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No hay comprobantes registrados.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => {
                    const stMeta = INVOICE_STATUS_META[inv.status];
                    return (
                      <tr key={inv.id}>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          <div>{formatDate(inv.issueDate)}</div>
                          {inv.dueDate && (
                            <div className="text-[11px] text-slate-400">
                              Vto: {formatDate(inv.dueDate)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#112240]">
                            {INVOICE_TYPE_META[inv.invoiceType].label}
                          </div>
                          <div className="font-mono text-xs text-slate-500">{inv.number}</div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              inv.direction === 'EMITIDA'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-indigo-50 text-indigo-700'
                            }`}
                          >
                            {inv.direction === 'EMITIDA' ? 'EMITIDA' : 'RECIBIDA'}
                          </span>
                          <div className="mt-0.5 text-slate-600">
                            {inv.supplier?.nombre ||
                              inv.counterpartyName ||
                              (inv.direction === 'EMITIDA' ? data.project.client.nombre : '-')}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-slate-600">
                          {formatMoney(inv.netAmount, inv.currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-[#112240]">
                          {formatMoney(inv.totalAmount, inv.currency)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${stMeta.badgeClass}`}
                          >
                            {stMeta.label}
                          </span>
                          {inv.paidAt && (
                            <div className="mt-0.5 text-[10px] text-slate-400">
                              {formatDate(inv.paidAt)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {inv.status !== 'PAGADA' && inv.status !== 'ANULADA' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayModalInvoice(inv);
                                  setPayDate(new Date().toISOString().slice(0, 10));
                                }}
                                title={
                                  inv.direction === 'EMITIDA' ? 'Marcar cobrada' : 'Marcar pagada'
                                }
                                className="rounded p-1.5 text-emerald-600 hover:bg-emerald-50"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteInvoice(inv)}
                              className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Subtab 2: Gastos sin Factura */}
      {subTab === 'expenses' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateExpense}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3"
          >
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            >
              {Object.entries(EXPENSE_CATEGORY_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
            <input
              required
              type="text"
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              placeholder="Descripción del gasto sin factura..."
              className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
            />
            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <select
              value={expCurrency}
              onChange={(e) => setExpCurrency(e.target.value as Currency)}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            >
              <option value="ARS">ARS</option>
              <option value="USD">USD</option>
            </select>
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="Monto"
              className="w-28 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
            />
            <button
              type="submit"
              disabled={savingExp}
              className="inline-flex items-center gap-1 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Categoría</th>
                  <th className="px-4 py-3">Descripción</th>
                  <th className="px-4 py-3 text-right">Monto</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.expenses.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      Sin gastos extras registrados.
                    </td>
                  </tr>
                ) : (
                  data.expenses.map((exp) => (
                    <tr key={exp.id}>
                      <td className="px-4 py-3 text-xs text-slate-600">{formatDate(exp.date)}</td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {EXPENSE_CATEGORY_META[exp.category].label}
                      </td>
                      <td className="px-4 py-3 text-sm text-[#112240]">{exp.description}</td>
                      <td className="px-4 py-3 text-right font-semibold text-amber-700">
                        {formatMoney(exp.amount, exp.currency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Subtab 3: Abonos y Prorrateo */}
      {subTab === 'subscriptions' && (
        <div className="space-y-4">
          {data.subscriptions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-400">
              No hay abonos configurados para este proyecto.
            </div>
          ) : (
            data.subscriptions.map((sub) => (
              <div
                key={sub.id}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-base font-bold text-[#112240]">{sub.name}</h4>
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
                        {SUBSCRIPTION_FREQUENCY_META[sub.frequency].label}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      Base: {formatMoney(sub.baseAmount, sub.currency)} + IVA {sub.ivaRatePct}% ·{' '}
                      {sub.totalPeriods} períodos · Ajuste:{' '}
                      {sub.adjustmentType === 'USD_TC'
                        ? 'Dólar (TC del día)'
                        : sub.adjustmentType === 'IPC_PCT'
                          ? 'IPC / % editable'
                          : 'Fijo'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteSubscription(sub.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {sub.periods.map((p) => {
                    const pMeta = SUBSCRIPTION_PERIOD_STATUS_META[p.status];
                    return (
                      <div
                        key={p.id}
                        className="flex flex-col justify-between rounded-lg border border-slate-200 p-3"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#112240]">
                              #{p.periodNumber} · {p.periodLabel}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${pMeta.badgeClass}`}
                            >
                              {pMeta.label}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                            <Calendar className="h-3 w-3" />
                            {formatDate(p.dueDate)}
                          </div>
                          <div className="mt-1 text-sm font-bold text-[#112240]">
                            {formatMoney(p.netAmount, sub.currency)}
                          </div>
                        </div>

                        {p.status === 'PENDIENTE' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setBillPeriod({ period: p, currency: sub.currency });
                              setBillInArs(sub.currency === 'USD');
                            }}
                            className="mt-2 w-full rounded-lg bg-[#29A8DC] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
                          >
                            Facturar período
                          </button>
                        ) : (
                          p.invoices?.[0] && (
                            <div className="mt-2 text-[11px] text-slate-500">
                              Fact: {p.invoices[0].number}
                            </div>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal Cargar Factura */}
      {showInvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-[#112240]">Registrar Factura</h3>
              <button
                type="button"
                onClick={() => setShowInvModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="mt-4 space-y-3">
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
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Proveedor
                    </label>
                    <select
                      value={invSupplierId}
                      onChange={(e) =>
                        setInvSupplierId(e.target.value ? Number(e.target.value) : '')
                      }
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
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Vencimiento
                  </label>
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Neto Gravado *
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={invNet}
                    onChange={(e) => setInvNet(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">IVA (%)</label>
                  <select
                    value={invIvaPct}
                    onChange={(e) => setInvIvaPct(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="21">21%</option>
                    <option value="10.5">10.5%</option>
                    <option value="27">27%</option>
                    <option value="0">0% / Exento</option>
                  </select>
                </div>
              </div>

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

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInvModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingInv}
                  className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4]"
                >
                  {savingInv ? 'Guardando...' : 'Registrar Factura'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Marcar Cobrada / Pagada */}
      {payModalInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleMarkPaid}
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl"
          >
            <h3 className="text-base font-bold text-[#112240]">
              {payModalInvoice.direction === 'EMITIDA'
                ? 'Registrar Cobro de Factura'
                : 'Registrar Pago a Proveedor'}
            </h3>
            <div className="text-xs text-slate-500">
              Comprobante: {payModalInvoice.number} ·{' '}
              {formatMoney(payModalInvoice.totalAmount, payModalInvoice.currency)}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Fecha de {payModalInvoice.direction === 'EMITIDA' ? 'cobro' : 'pago'}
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
                onClick={() => setPayModalInvoice(null)}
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
      )}

      {/* Modal Nuevo Abono */}
      {showSubModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreateSubscription}
            className="w-full max-w-lg space-y-3 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-lg font-bold text-[#112240]">Configurar Abono / Prorrateo</h3>
              <button
                type="button"
                onClick={() => setShowSubModal(false)}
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
                onClick={() => setShowSubModal(false)}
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
      )}

      {/* Modal Facturar Período */}
      {billPeriod && (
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
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  N° Factura *
                </label>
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
                onClick={() => setBillPeriod(null)}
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
      )}

      <FinanceEntryWizardModal
        open={showEntryWizard}
        onClose={() => setShowEntryWizard(false)}
        onSaved={loadFinance}
        fixedProjectId={projectId}
        defaultUsdRate={data.defaultUsdRate}
      />

      <SecurityConfirmModal
        open={Boolean(deleteInvTarget)}
        title={`Enviar Factura ${deleteInvTarget?.number || ''} a Papelera`}
        description="La factura dejará de computar en el resultado del proyecto y podrá ser restaurada solo por un Administrador."
        confirmLabel="Enviar a papelera"
        variant="danger"
        loading={deletingInv}
        error={deleteInvError}
        onCancel={() => setDeleteInvTarget(null)}
        onConfirm={confirmDeleteInvoice}
      />
    </div>
  );
}
