import { RotateCcw } from 'lucide-react';
import { formatDate, formatMoney } from '../../lib/format';
import type { TrashResponse } from '../../types';

interface AuditTrashViewProps {
  trash: TrashResponse | null;
  onSelectRestore: (target: { kind: 'project' | 'invoice'; id: number; label: string }) => void;
}

export function AuditTrashView({ trash, onSelectRestore }: AuditTrashViewProps) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-[#112240]">
          Proyectos en Papelera ({trash?.projects.length ?? 0})
        </h2>
        <div className="mt-3 space-y-2">
          {!trash?.projects.length ? (
            <div className="text-xs text-slate-400">No hay proyectos eliminados.</div>
          ) : (
            trash.projects.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-xs"
              >
                <div>
                  <div className="font-bold text-[#112240]">
                    {p.code} — {p.name}
                  </div>
                  <div className="text-slate-500">
                    {p.client.nombre} · Motivo: {p.deletionReason || '-'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectRestore({ kind: 'project', id: p.id, label: p.code })}
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restaurar
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-[#112240]">
          Facturas en Papelera ({trash?.invoices.length ?? 0})
        </h2>
        <div className="mt-3 space-y-2">
          {!trash?.invoices.length ? (
            <div className="text-xs text-slate-400">No hay facturas eliminadas.</div>
          ) : (
            trash.invoices.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-xs"
              >
                <div>
                  <div className="font-bold text-[#112240]">
                    {inv.number} ({inv.project?.code || 'Gastos Generales'}) ·{' '}
                    {formatMoney(inv.totalAmount, inv.currency)}
                  </div>
                  <div className="text-slate-500">
                    Eliminada: {formatDate(inv.deletedAt)} · Motivo: {inv.deletionReason || '-'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSelectRestore({ kind: 'invoice', id: inv.id, label: inv.number })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restaurar
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
