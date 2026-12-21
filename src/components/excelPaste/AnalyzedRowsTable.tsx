import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatMoney } from '../../lib/format';
import { SupplierSelect } from '../SupplierSelect';
import type { Supplier } from '../../types';
import type { ParsedRowPreview } from './parser';

interface AnalyzedRowsTableProps {
  rows: ParsedRowPreview[];
  isPrivileged: boolean;
  suppliers: Supplier[];
  onUpdateRow: (index: number, patch: Partial<ParsedRowPreview>) => void;
  onSupplierCreated: (s: Supplier) => void;
}

export function AnalyzedRowsTable({
  rows,
  isPrivileged,
  suppliers,
  onUpdateRow,
  onSupplierCreated,
}: AnalyzedRowsTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-50 uppercase text-[#5F717E]">
          <tr>
            <th className="px-3 py-2">Estado</th>
            <th className="px-3 py-2">Código</th>
            <th className="px-3 py-2">Descripción</th>
            <th className="px-3 py-2 text-center">Cant.</th>
            <th className="px-3 py-2 text-right">Precio USD</th>
            {isPrivileged && <th className="px-3 py-2">Guardar en Catálogo</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, idx) => (
            <tr key={idx} className={r.matchedProduct ? 'bg-emerald-50/30' : 'bg-amber-50/30'}>
              <td className="px-3 py-2">
                {r.matchedProduct ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3" /> Catálogo
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    <AlertTriangle className="h-3 w-3" /> Manual
                  </span>
                )}
              </td>
              <td className="px-3 py-2 font-mono font-semibold">{r.codigo}</td>
              <td className="px-3 py-2">{r.descripcion}</td>
              <td className="px-3 py-2 text-center">{r.cantidad}</td>
              <td className="px-3 py-2 text-right font-semibold">
                {r.matchedProduct
                  ? formatMoney(r.matchedProduct.precioReferenciaUsd, 'USD')
                  : formatMoney(r.precio, 'USD')}
              </td>
              {isPrivileged && (
                <td className="px-3 py-2">
                  {!r.matchedProduct ? (
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 text-[11px]">
                        <input
                          type="checkbox"
                          checked={r.saveToCatalog}
                          onChange={(e) => onUpdateRow(idx, { saveToCatalog: e.target.checked })}
                        />
                        Guardar
                      </label>
                      {r.saveToCatalog && (
                        <SupplierSelect
                          value={r.proveedor}
                          onChange={(val) => onUpdateRow(idx, { proveedor: val })}
                          suppliers={suppliers}
                          onSupplierCreated={onSupplierCreated}
                          className="w-36"
                        />
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 text-[11px] text-[#0C3A5E]">
                        <input
                          type="checkbox"
                          checked={r.updateInCatalog}
                          onChange={(e) => onUpdateRow(idx, { updateInCatalog: e.target.checked })}
                        />
                        Actualizar
                      </label>
                      {r.updateInCatalog && (
                        <SupplierSelect
                          value={r.proveedor}
                          onChange={(val) => onUpdateRow(idx, { proveedor: val })}
                          suppliers={suppliers}
                          onSupplierCreated={onSupplierCreated}
                          className="w-36"
                        />
                      )}
                    </div>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
