import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import type { AuditLogItem, AuditLogResponse } from '../types';

export function ProjectAuditTab({ projectId }: { projectId: number }) {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .get<AuditLogResponse>(`/api/audit?projectId=${projectId}&pageSize=60`)
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Error cargando historial'))
      .finally(() => setLoading(false));
  }, [projectId]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Cargando historial del proyecto...
      </div>
    );
  }

  if (error) {
    return <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#112240]">
          <ShieldCheck className="h-4 w-4 text-[#29A8DC]" />
          Historial de responsabilidades y autorizaciones del proyecto
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
          <Lock className="h-3 w-3" />
          Solo lectura
        </span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-400">
          Aún no hay eventos registrados para este proyecto.
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#112240]">{item.userName}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    {item.userRole}
                  </span>
                </div>
                <span className="text-[11px] text-slate-400">
                  {new Date(item.createdAt).toLocaleString('es-AR')}
                </span>
              </div>

              <div className="mt-1 text-sm text-[#112240]">{item.summary}</div>

              {item.changes && Object.keys(item.changes).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {Object.entries(item.changes).map(([field, diff]) => (
                    <span
                      key={field}
                      className="inline-flex items-center gap-1 rounded bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600"
                    >
                      <strong className="font-mono text-[10px] uppercase">{field}:</strong>
                      <span className="text-rose-600 line-through">
                        {String(diff.before ?? '—')}
                      </span>
                      <span>→</span>
                      <span className="font-semibold text-emerald-700">
                        {String(diff.after ?? '—')}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
