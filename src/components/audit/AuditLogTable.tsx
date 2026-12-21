import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ShieldCheck } from 'lucide-react';
import type { AuditLogResponse } from '../../types';
import { ACTION_BADGES, ENTITY_LABELS, formatDateTime } from './constants';

interface AuditLogTableProps {
  data: AuditLogResponse | null;
  loading: boolean;
  page: number;
  onChangePage: (page: number) => void;
}

export function AuditLogTable({ data, loading, page, onChangePage }: AuditLogTableProps) {
  const [expandedId, setExpandedId] = useState<number | null>(null);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">Cargando registros...</div>
      ) : !data || data.items.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-400">
          <ShieldCheck className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          No hay eventos de auditoría con los filtros seleccionados.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Fecha / Hora</th>
                <th className="px-4 py-3">Usuario</th>
                <th className="px-4 py-3">Acción</th>
                <th className="px-4 py-3">Módulo</th>
                <th className="px-4 py-3">Detalle</th>
                <th className="px-4 py-3 text-right">Cambios</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((item) => {
                const act = ACTION_BADGES[item.action] || {
                  label: item.action,
                  cls: 'bg-slate-100 text-slate-700 border-slate-200',
                };
                const isOpen = expandedId === item.id;
                const hasChanges = item.changes && Object.keys(item.changes).length > 0;

                return (
                  <React.Fragment key={item.id}>
                    <tr className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-bold text-[#112240]">{item.userName}</div>
                        <div className="text-[10px] text-slate-400">{item.userRole}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${act.cls}`}
                        >
                          {act.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{ENTITY_LABELS[item.entityType] || item.entityType}</div>
                        {item.projectId ? (
                          <Link
                            to={`/projects/${item.projectId}`}
                            className="font-mono text-[11px] text-[#29A8DC] hover:underline"
                          >
                            {item.entityLabel || `Proyecto #${item.projectId}`}
                          </Link>
                        ) : item.opportunityId ? (
                          <Link
                            to={`/pipeline?open=${item.opportunityId}`}
                            className="text-[11px] text-[#29A8DC] hover:underline"
                          >
                            {item.entityLabel || `Oportunidad #${item.opportunityId}`}
                          </Link>
                        ) : (
                          item.entityLabel && (
                            <div className="font-mono text-[11px] text-slate-400">
                              {item.entityLabel}
                            </div>
                          )
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#112240]">{item.summary}</td>
                      <td className="px-4 py-3 text-right">
                        {hasChanges && (
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : item.id)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                          >
                            Ver diff
                            {isOpen ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </button>
                        )}
                      </td>
                    </tr>

                    {isOpen && hasChanges && (
                      <tr className="bg-slate-50">
                        <td colSpan={6} className="px-6 py-3">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {Object.entries(item.changes!).map(([field, diff]) => (
                              <div
                                key={field}
                                className="rounded-lg border border-slate-200 bg-white p-2 text-xs"
                              >
                                <div className="font-mono text-[10px] font-bold uppercase text-slate-400">
                                  {field}
                                </div>
                                <div className="mt-1 flex items-center gap-2">
                                  <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700 line-through">
                                    {String(diff.before ?? '—')}
                                  </span>
                                  <span className="text-slate-400">→</span>
                                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">
                                    {String(diff.after ?? '—')}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
          <span>
            Mostrando página {data.page} de {data.totalPages} ({data.total} eventos)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onChangePage(page - 1)}
              className="rounded border border-slate-200 p-1.5 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={page >= data.totalPages}
              onClick={() => onChangePage(page + 1)}
              className="rounded border border-slate-200 p-1.5 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
