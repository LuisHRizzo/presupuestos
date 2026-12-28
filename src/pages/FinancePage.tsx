import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Landmark, Plus, Repeat, TrendingUp } from 'lucide-react';
import { api } from '../lib/api';
import { PROJECT_STATUS_META, formatDate, formatMoney } from '../lib/format';
import { FinanceEntryWizardModal } from '../components/wizards/FinanceEntryWizardModal';
import { GeneralExpensesSection } from '../components/finance/GeneralExpensesSection';
import type { Currency, FinanceOverviewResponse } from '../types';

export function FinancePage() {
  const [data, setData] = useState<FinanceOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [displayCurrency, setDisplayCurrency] = useState<Currency>('ARS');
  const [showWizard, setShowWizard] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<FinanceOverviewResponse>('/api/finance/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando contabilidad');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleQuickMarkPaid = async (invoiceId: number) => {
    try {
      await api.patch(`/api/invoices/${invoiceId}`, {
        status: 'PAGADA',
        paidAt: new Date().toISOString().slice(0, 10),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando factura');
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Cargando tablero contable...
      </div>
    );
  }

  if (!data) return null;

  const totals = displayCurrency === 'ARS' ? data.totalsArs : data.totalsUsd;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#112240]">Contabilidad & Rentabilidad</h1>
          <p className="text-sm text-slate-500">
            Consolidado de facturación, compras, gastos sin factura, impuestos y abonos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            {(['ARS', 'USD'] as Currency[]).map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => setDisplayCurrency(curr)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  displayCurrency === curr
                    ? 'bg-[#112240] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {curr}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowWizard(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#2295c4]"
          >
            <Plus className="h-4 w-4" />
            Cargar Factura / Gasto
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* KPIs Consolidados */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Facturado Neto Total</div>
          <div className="mt-1 text-xl font-bold text-[#112240]">
            {formatMoney(totals.invoicedNet, displayCurrency)}
          </div>
          <div className="text-xs text-slate-400">TC ref: ${data.defaultUsdRate}</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Compras + Gastos sin Factura</div>
          <div className="mt-1 text-xl font-bold text-[#112240]">
            {formatMoney(totals.purchasesNet + totals.informalExpenses, displayCurrency)}
          </div>
          <div className="text-xs text-amber-700">
            Sin factura: {formatMoney(totals.informalExpenses, displayCurrency)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Impuestos Consolidados</div>
          <div className="mt-1 text-xl font-bold text-rose-700">
            {formatMoney(
              Math.max(0, totals.ivaBalance) + totals.iibbNetPayable + totals.gananciasNetPayable,
              displayCurrency,
            )}
          </div>
          <div className="text-xs text-slate-500">
            IVA: {formatMoney(totals.ivaBalance, displayCurrency)} · IIBB:{' '}
            {formatMoney(totals.iibbBalance ?? totals.iibbNetPayable, displayCurrency)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Resultado Real Consolidado</span>
            <Landmark className="h-4 w-4 text-emerald-600" />
          </div>
          <div
            className={`mt-1 text-xl font-bold ${
              totals.realNetResult >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {formatMoney(totals.realNetResult, displayCurrency)}
          </div>
          <div className="text-xs text-slate-400">{data.projects.length} proyectos</div>
        </div>
      </div>

      {/* Abonos pendientes de facturar */}
      {data.dueSubscriptionPeriods.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <h2 className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <Repeat className="h-4 w-4" />
            Abonos pendientes de facturar hasta fin de mes ({data.dueSubscriptionPeriods.length})
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.dueSubscriptionPeriods.map((p) => (
              <Link
                key={p.id}
                to={`/projects/${p.subscription.project.id}`}
                className="flex items-center justify-between rounded-lg border border-amber-200 bg-white p-3 hover:border-[#29A8DC]"
              >
                <div>
                  <div className="text-xs font-bold text-[#112240]">
                    {p.subscription.project.code} · {p.periodLabel}
                  </div>
                  <div className="text-xs text-slate-500">
                    {p.subscription.project.client.nombre} — {p.subscription.name}
                  </div>
                </div>
                <div className="text-sm font-bold text-[#112240]">
                  {formatMoney(p.netAmount, p.subscription.currency)}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Cobros y Pagos Pendientes */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-bold text-[#112240]">
            Facturas Emitidas Pendientes de Cobro ({data.pendingClientInvoices.length})
          </h3>
          <div className="mt-3 space-y-2">
            {data.pendingClientInvoices.length === 0 ? (
              <div className="text-xs text-slate-400">Sin cobros pendientes.</div>
            ) : (
              data.pendingClientInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 text-xs"
                >
                  <div>
                    <Link
                      to={`/projects/${inv.project.id}`}
                      className="font-bold text-[#112240] hover:underline"
                    >
                      {inv.project.code} · {inv.number}
                    </Link>
                    <div className="text-slate-500">
                      {inv.project.client.nombre} · Vto: {formatDate(inv.dueDate)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#112240]">
                      {formatMoney(inv.totalAmount, inv.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleQuickMarkPaid(inv.id)}
                      title="Marcar cobrada hoy"
                      className="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-bold text-[#112240]">
            Facturas de Proveedores Pendientes de Pago ({data.pendingSupplierInvoices.length})
          </h3>
          <div className="mt-3 space-y-2">
            {data.pendingSupplierInvoices.length === 0 ? (
              <div className="text-xs text-slate-400">Sin pagos pendientes a proveedores.</div>
            ) : (
              data.pendingSupplierInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 text-xs"
                >
                  <div>
                    {inv.project ? (
                      <Link
                        to={`/projects/${inv.project.id}`}
                        className="font-bold text-[#112240] hover:underline"
                      >
                        {inv.project.code} · {inv.number}
                      </Link>
                    ) : (
                      <span className="font-bold text-[#112240]">
                        Gastos Generales · {inv.number}
                      </span>
                    )}
                    <div className="text-slate-500">
                      {inv.supplier?.nombre || inv.counterpartyName || 'Proveedor'}
                      {inv.assignedUser?.nombre ? ` · ${inv.assignedUser.nombre}` : ''} · Vto:{' '}
                      {formatDate(inv.dueDate)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#112240]">
                      {formatMoney(inv.totalAmount, inv.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleQuickMarkPaid(inv.id)}
                      title="Marcar pagada hoy"
                      className="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Rentabilidad por Proyecto */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
          <TrendingUp className="h-4 w-4 text-[#29A8DC]" />
          <h2 className="text-sm font-bold text-[#112240]">Rentabilidad por Proyecto</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Proyecto</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Facturado Neto</th>
                <th className="px-4 py-3 text-right">Compras + Gastos</th>
                <th className="px-4 py-3 text-right">Impuestos</th>
                <th className="px-4 py-3 text-right">Resultado Real</th>
                <th className="px-4 py-3 text-right">Margen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.projects.map((p) => {
                const s = displayCurrency === 'ARS' ? p.summaryArs : p.summaryUsd;
                const stMeta = PROJECT_STATUS_META[p.status];
                const taxes = Math.max(0, s.ivaBalance) + s.iibbNetPayable + s.gananciasNetPayable;
                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        to={`/projects/${p.id}`}
                        className="font-bold text-[#112240] hover:text-[#29A8DC]"
                      >
                        {p.code} — {p.name}
                      </Link>
                      <div className="text-xs text-slate-500">{p.client.nombre}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${stMeta.badgeClass}`}
                      >
                        {stMeta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatMoney(s.invoicedNet, displayCurrency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatMoney(s.purchasesNet + s.informalExpenses, displayCurrency)}
                    </td>
                    <td className="px-4 py-3 text-right text-rose-700">
                      {formatMoney(taxes, displayCurrency)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-bold ${
                        s.realNetResult >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatMoney(s.realNetResult, displayCurrency)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{s.realMarginPct}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <GeneralExpensesSection
        invoices={data.generalInvoices || []}
        expenses={data.generalExpenses || []}
        onReload={load}
        onError={setError}
        onQuickMarkPaid={handleQuickMarkPaid}
      />

      <FinanceEntryWizardModal
        open={showWizard}
        onClose={() => setShowWizard(false)}
        onSaved={load}
        defaultUsdRate={data.defaultUsdRate}
      />
    </div>
  );
}
