import { Link } from 'react-router-dom';
import { DollarSign, RefreshCw } from 'lucide-react';
import { formatDate, formatMoney } from '../../lib/format';
import type { CommissionsOverviewResponse } from '../../types';

interface HomeCommissionsCardProps {
  commissionsData: CommissionsOverviewResponse | null;
  isAdmin: boolean;
  syncing: boolean;
  onSync: () => Promise<void>;
  onQuickPay: (commissionId: number) => Promise<void>;
}

export function HomeCommissionsCard({
  commissionsData,
  isAdmin,
  syncing,
  onSync,
  onQuickPay,
}: HomeCommissionsCardProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#112240]">
            <DollarSign className="h-4 w-4 text-emerald-600" />
            Comisiones a Pagar
          </h2>
          <p className="text-xs text-slate-500">
            Calculadas sobre el total del valor de referencia antes del markup de Iotek.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {commissionsData && (
            <div className="flex items-center gap-2 text-xs">
              {commissionsData.totalsByCurrency.USD.pending > 0 && (
                <span className="rounded-full bg-amber-50 px-2.5 py-1 font-bold text-amber-700">
                  Pendiente USD: {formatMoney(commissionsData.totalsByCurrency.USD.pending, 'USD')}
                </span>
              )}
              {(commissionsData.totalsInArs?.pending ?? 0) > 0 && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700">
                  A pagar en ARS: {formatMoney(commissionsData.totalsInArs!.pending, 'ARS')}
                </span>
              )}
            </div>
          )}
          {isAdmin && (
            <button
              type="button"
              disabled={syncing}
              onClick={onSync}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sincronizar
            </button>
          )}
          <Link
            to="/projects?tab=commissions"
            className="text-xs font-semibold text-[#29A8DC] hover:underline"
          >
            Ver todas
          </Link>
        </div>
      </div>

      {!commissionsData || commissionsData.items.length === 0 ? (
        <div className="mt-3 rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-400">
          Sin comisiones registradas todavía. Configurá el % en Configuración → Usuarios y
          sincronizá proyectos.
        </div>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Proyecto / Cliente</th>
                <th className="px-3 py-2">Usuario</th>
                <th className="px-3 py-2 text-right">Base Referencia</th>
                <th className="px-3 py-2 text-center">%</th>
                <th className="px-3 py-2 text-right">Comisión</th>
                <th className="px-3 py-2 text-center">Estado</th>
                {isAdmin && <th className="px-3 py-2 text-right">Acción</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {commissionsData.items.slice(0, 8).map((c) => {
                const pendingAmt = Math.max(
                  0,
                  c.commissionAmount - (c.status === 'PAGADA' ? c.commissionAmount : c.paidAmount),
                );
                return (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5">
                      <Link
                        to={`/projects/${c.project.id}`}
                        className="font-mono font-bold text-[#29A8DC] hover:underline"
                      >
                        {c.project.code}
                      </Link>
                      <div className="max-w-[220px] truncate font-medium text-[#112240]">
                        {c.project.name}
                      </div>
                      <div className="text-[11px] text-slate-400">{c.project.client.nombre}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-[#112240]">
                        {c.user?.nombre || c.personName || 'Sin nombre'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {c.roleLabel || c.user?.role || 'Externo'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-slate-600">
                      {formatMoney(c.baseAmount, c.currency)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-semibold text-[#112240]">
                      {c.commissionPct}%
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="font-bold text-[#112240]">
                        {formatMoney(c.commissionAmount, c.currency)}
                      </div>
                      {c.currency === 'USD' && c.commissionAmountArs !== undefined && (
                        <div className="text-[10px] font-medium text-emerald-700">
                          ≈ {formatMoney(c.commissionAmountArs, 'ARS')} (TC $
                          {c.effectiveExchangeRate})
                        </div>
                      )}
                      {c.status === 'PARCIAL' && (
                        <div className="text-[10px] text-amber-600">
                          Resta {formatMoney(pendingAmt, c.currency)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          c.status === 'PAGADA'
                            ? 'bg-emerald-50 text-emerald-700'
                            : c.status === 'PARCIAL'
                              ? 'bg-sky-50 text-sky-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-2.5 text-right">
                        {c.status !== 'PAGADA' ? (
                          <button
                            type="button"
                            onClick={() => onQuickPay(c.id)}
                            className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            Pagada
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {c.paidAt ? formatDate(c.paidAt) : '—'}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
