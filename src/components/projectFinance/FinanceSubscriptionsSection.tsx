import { Calendar, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import {
  SUBSCRIPTION_FREQUENCY_META,
  SUBSCRIPTION_PERIOD_STATUS_META,
  formatDate,
  formatMoney,
} from '../../lib/format';
import type { ProjectSubscription, SubscriptionPeriod } from '../../types';

interface FinanceSubscriptionsSectionProps {
  subscriptions: ProjectSubscription[];
  onOpenBillPeriod: (sub: ProjectSubscription, period: SubscriptionPeriod) => void;
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
}

export function FinanceSubscriptionsSection({
  subscriptions,
  onOpenBillPeriod,
  onReload,
  onError,
}: FinanceSubscriptionsSectionProps) {
  const handleDeleteSubscription = async (id: number) => {
    if (!window.confirm('¿Eliminar este abono y sus períodos pendientes?')) return;
    try {
      await api.delete(`/api/subscriptions/${id}`);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error eliminando abono');
    }
  };

  return (
    <div className="space-y-4">
      {subscriptions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-400">
          No hay abonos configurados para este proyecto.
        </div>
      ) : (
        subscriptions.map((sub) => (
          <div key={sub.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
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
                        onClick={() => onOpenBillPeriod(sub, p)}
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
  );
}
