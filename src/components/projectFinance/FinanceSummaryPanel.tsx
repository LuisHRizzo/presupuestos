import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import type { Currency, ProjectFinanceResponse } from '../../types';

interface FinanceSummaryPanelProps {
  projectId: number;
  data: ProjectFinanceResponse;
  displayCurrency: Currency;
  onChangeCurrency: (c: Currency) => void;
  onReload: () => Promise<void>;
  onRatesUpdated?: () => void;
  onError: (msg: string) => void;
  onOpenEntryWizard: () => void;
}

export function FinanceSummaryPanel({
  projectId,
  data,
  displayCurrency,
  onChangeCurrency,
  onReload,
  onRatesUpdated,
  onError,
  onOpenEntryWizard,
}: FinanceSummaryPanelProps) {
  const { isAdmin } = useAuth();
  const [iibbRate, setIibbRate] = useState(String(data.project.iibbRatePct ?? 3.5));
  const [gananciasRate, setGananciasRate] = useState(String(data.project.gananciasRatePct ?? 30));
  const [exchangeRate, setExchangeRate] = useState(
    data.project.exchangeRate ? String(data.project.exchangeRate) : '',
  );
  const [savingRates, setSavingRates] = useState(false);

  useEffect(() => {
    setIibbRate(String(data.project.iibbRatePct ?? 3.5));
    setGananciasRate(String(data.project.gananciasRatePct ?? 30));
    setExchangeRate(data.project.exchangeRate ? String(data.project.exchangeRate) : '');
  }, [data.project.iibbRatePct, data.project.gananciasRatePct, data.project.exchangeRate]);

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRates(true);
    try {
      const payload: Record<string, number | null> = {
        iibbRatePct: Number(iibbRate) || 0,
        gananciasRatePct: Number(gananciasRate) || 0,
      };
      if (isAdmin) {
        const trimmed = exchangeRate.trim();
        payload.exchangeRate = trimmed === '' ? null : Number(trimmed);
      }
      await api.patch(`/api/projects/${projectId}`, payload);
      await onReload();
      onRatesUpdated?.();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error actualizando alícuotas');
    } finally {
      setSavingRates(false);
    }
  };

  const summary = displayCurrency === 'ARS' ? data.summaryArs : data.summaryUsd;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Ver análisis en:</span>
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5">
            {(['ARS', 'USD'] as Currency[]).map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => onChangeCurrency(curr)}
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
          <span className="text-xs text-slate-400">TC ref: ${data.defaultUsdRate}</span>
        </div>

        <form onSubmit={handleSaveRates} className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <label
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-600"
              title="Tipo de cambio de referencia del proyecto (vacío usa el global)"
            >
              TC ref ($)
              <input
                type="number"
                min="1"
                step="0.01"
                placeholder={String(data.globalUsdRate ?? data.defaultUsdRate)}
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                className="w-24 rounded border border-slate-200 px-2 py-1 text-xs"
              />
            </label>
          )}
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
            onClick={onOpenEntryWizard}
            className="inline-flex items-center gap-1 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
          >
            <Plus className="h-3.5 w-3.5" />
            Registro guiado
          </button>
        </form>
      </div>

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
            <div>
              Compras c/Factura (neto): {formatMoney(summary.purchasesNet, displayCurrency)}
            </div>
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
              Math.max(0, summary.ivaBalance) +
                summary.iibbNetPayable +
                summary.gananciasNetPayable,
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
              {(() => {
                const iibbBalance =
                  summary.iibbBalance ?? summary.iibbEstimated - summary.iibbRetPer;
                return (
                  <>
                    IIBB ({summary.iibbRatePct}% · {iibbBalance >= 0 ? 'a pagar' : 'a favor'}):{' '}
                    <span
                      className={`font-semibold ${
                        iibbBalance < 0 ? 'text-emerald-700' : 'text-[#112240]'
                      }`}
                    >
                      {formatMoney(iibbBalance, displayCurrency)}
                    </span>
                    {summary.iibbRetPer > 0 && (
                      <span className="ml-1 text-[11px] text-slate-400">
                        (Ret/Per: {formatMoney(summary.iibbRetPer, displayCurrency)})
                      </span>
                    )}
                  </>
                );
              })()}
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
    </>
  );
}
