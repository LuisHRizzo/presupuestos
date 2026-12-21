import { OPPORTUNITY_STAGE_META, formatDate, formatMoney } from '../../lib/format';
import type { Opportunity } from '../../types';
import { isOverdue } from './types';

interface PipelineListTableProps {
  opportunities: Opportunity[];
  onOpenDetail: (id: number) => void;
}

export function PipelineListTable({ opportunities, onOpenDetail }: PipelineListTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Oportunidad</th>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Etapa</th>
              <th className="px-4 py-3">Monto Est.</th>
              <th className="px-4 py-3">Próx. Seguimiento</th>
              <th className="px-4 py-3">Presupuestos</th>
              <th className="px-4 py-3">Responsable</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {opportunities.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  No hay oportunidades con los filtros actuales.
                </td>
              </tr>
            ) : (
              opportunities.map((opp) => {
                const meta = OPPORTUNITY_STAGE_META[opp.stage];
                const overdue =
                  opp.stage !== 'GANADA' &&
                  opp.stage !== 'PERDIDA' &&
                  isOverdue(opp.nextFollowUpAt);
                return (
                  <tr
                    key={opp.id}
                    onClick={() => onOpenDetail(opp.id)}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 font-semibold text-[#112240]">
                      <div>{opp.title}</div>
                      {opp.stage === 'GANADA' && opp.hasPurchaseOrder && (
                        <div className="text-xs font-normal text-emerald-700">
                          OC: {opp.purchaseOrderNumber || 'Sí'}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{opp.client.nombre}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                      >
                        {meta.label} ({opp.probability}%)
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#112240]">
                      {formatMoney(opp.estimatedAmount, opp.currency)}
                    </td>
                    <td className="px-4 py-3">
                      {opp.nextFollowUpAt ? (
                        <span
                          className={overdue ? 'font-semibold text-rose-600' : 'text-slate-600'}
                        >
                          {formatDate(opp.nextFollowUpAt)}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{opp._count?.quotes ?? 0}</td>
                    <td className="px-4 py-3 text-slate-600">{opp.owner.nombre}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
