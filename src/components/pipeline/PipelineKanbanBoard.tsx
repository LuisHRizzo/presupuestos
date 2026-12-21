import { useState } from 'react';
import { Clock, FileText } from 'lucide-react';
import {
  OPPORTUNITY_STAGES,
  OPPORTUNITY_STAGE_META,
  formatDate,
  formatMoney,
} from '../../lib/format';
import type { Opportunity, OpportunityStage } from '../../types';
import { isOverdue } from './types';

interface PipelineKanbanBoardProps {
  opportunities: Opportunity[];
  groupedByStage: Record<OpportunityStage, Opportunity[]>;
  onOpenDetail: (id: number) => void;
  onRequestStageChange: (opp: Opportunity, targetStage: OpportunityStage) => void;
}

export function PipelineKanbanBoard({
  opportunities,
  groupedByStage,
  onOpenDetail,
  onRequestStageChange,
}: PipelineKanbanBoardProps) {
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverStage, setDragOverStage] = useState<OpportunityStage | null>(null);

  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {OPPORTUNITY_STAGES.map((stage) => {
        const meta = OPPORTUNITY_STAGE_META[stage];
        const items = groupedByStage[stage] || [];
        const isOver = dragOverStage === stage;

        return (
          <div
            key={stage}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverStage(stage);
            }}
            onDragLeave={() => setDragOverStage(null)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverStage(null);
              const id = Number(e.dataTransfer.getData('text/plain')) || draggingId;
              setDraggingId(null);
              if (!id) return;
              const opp = opportunities.find((o) => o.id === id);
              if (opp) onRequestStageChange(opp, stage);
            }}
            className={`flex min-w-[270px] flex-1 flex-col rounded-xl border border-slate-200 border-t-4 ${meta.columnBorderClass} bg-slate-50/70 transition ${
              isOver ? 'ring-2 ring-[#29A8DC]' : ''
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2.5">
              <div>
                <div className="text-xs font-bold text-[#112240]">{meta.label}</div>
                <div className="text-[11px] text-slate-400">{meta.defaultProbability}% prob.</div>
              </div>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                {items.length}
              </span>
            </div>

            <div className="flex-1 space-y-2.5 p-2.5">
              {items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
                  Sin oportunidades
                </div>
              ) : (
                items.map((opp) => {
                  const overdue =
                    opp.stage !== 'GANADA' &&
                    opp.stage !== 'PERDIDA' &&
                    isOverdue(opp.nextFollowUpAt);
                  return (
                    <div
                      key={opp.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggingId(opp.id);
                        e.dataTransfer.setData('text/plain', String(opp.id));
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverStage(null);
                      }}
                      onClick={() => onOpenDetail(opp.id)}
                      className="cursor-pointer rounded-lg border border-slate-200 bg-white p-3 shadow-xs transition hover:border-[#29A8DC] hover:shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="line-clamp-2 text-sm font-semibold text-[#112240]">
                          {opp.title}
                        </h3>
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {opp.probability}%
                        </span>
                      </div>

                      <div className="mt-1 text-xs font-medium text-slate-600">
                        {opp.client.nombre}
                        {opp.contact ? ` · ${opp.contact.nombre}` : ''}
                      </div>

                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-sm font-bold text-[#112240]">
                          {formatMoney(opp.estimatedAmount, opp.currency)}
                        </span>
                        <span className="text-[11px] text-slate-400">{opp.owner.nombre}</span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {opp.nextFollowUpAt && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              overdue ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            {formatDate(opp.nextFollowUpAt)}
                          </span>
                        )}

                        {(opp._count?.quotes ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-700">
                            <FileText className="h-3 w-3" />
                            {opp._count?.quotes} pres.
                          </span>
                        )}

                        {opp.stage === 'GANADA' && (
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              opp.hasPurchaseOrder
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {opp.hasPurchaseOrder
                              ? `OC ${opp.purchaseOrderNumber || 'Cargada'}`
                              : 'Sin OC'}
                          </span>
                        )}
                      </div>

                      <div
                        className="mt-2 border-t border-slate-100 pt-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          value={opp.stage}
                          onChange={(e) =>
                            onRequestStageChange(opp, e.target.value as OpportunityStage)
                          }
                          className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600 focus:border-[#29A8DC] focus:outline-none"
                        >
                          {OPPORTUNITY_STAGES.map((st) => (
                            <option key={st} value={st}>
                              Mover a: {OPPORTUNITY_STAGE_META[st].shortLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
