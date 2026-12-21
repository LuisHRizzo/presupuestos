import { SupplierSelect } from '../SupplierSelect';
import type { Supplier } from '../../types';

interface ColumnMappingPanelProps {
  parsedRowCount: number;
  hasHeader: boolean;
  isPrivileged: boolean;
  defaultProvider: string;
  suppliers: Supplier[];
  headers: string[];
  dataRowsPreview: string[][];
  showPreview: boolean;
  analyzing: boolean;
  colCode: number;
  colDesc: number;
  colQty: number;
  colPrice: number;
  colIva: number;
  onChangeHasHeader: (val: boolean) => void;
  onChangeDefaultProvider: (val: string) => void;
  onSupplierCreated: (s: Supplier) => void;
  onChangeColCode: (val: number) => void;
  onChangeColDesc: (val: number) => void;
  onChangeColQty: (val: number) => void;
  onChangeColPrice: (val: number) => void;
  onChangeColIva: (val: number) => void;
  onAnalyze: () => void;
}

export function ColumnMappingPanel({
  parsedRowCount,
  hasHeader,
  isPrivileged,
  defaultProvider,
  suppliers,
  headers,
  dataRowsPreview,
  showPreview,
  analyzing,
  colCode,
  colDesc,
  colQty,
  colPrice,
  colIva,
  onChangeHasHeader,
  onChangeDefaultProvider,
  onSupplierCreated,
  onChangeColCode,
  onChangeColDesc,
  onChangeColQty,
  onChangeColPrice,
  onChangeColIva,
  onAnalyze,
}: ColumnMappingPanelProps) {
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F3F6F8] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-xs font-semibold text-[#071A2B]">
          <input
            type="checkbox"
            checked={hasHeader}
            onChange={(e) => onChangeHasHeader(e.target.checked)}
          />
          La primera fila son encabezados ({parsedRowCount} fila/s detectada/s)
        </label>
        {isPrivileged && (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#5F717E]">Proveedor por defecto:</span>
            <SupplierSelect
              value={defaultProvider}
              onChange={onChangeDefaultProvider}
              suppliers={suppliers}
              onSupplierCreated={onSupplierCreated}
              className="w-44"
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[
          { label: 'Col. Código', val: colCode, set: onChangeColCode },
          { label: 'Col. Descripción', val: colDesc, set: onChangeColDesc },
          { label: 'Col. Cantidad', val: colQty, set: onChangeColQty },
          {
            label: isPrivileged ? 'Col. Costo USD' : 'Col. Precio Ref USD',
            val: colPrice,
            set: onChangeColPrice,
          },
          { label: 'Col. IVA %', val: colIva, set: onChangeColIva },
        ].map((cfg) => (
          <div key={cfg.label}>
            <label className="mb-1 block text-[11px] font-semibold text-[#5F717E]">
              {cfg.label}
            </label>
            <select
              value={cfg.val}
              onChange={(e) => cfg.set(Number(e.target.value))}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
            >
              <option value={-1}>-- Ninguna --</option>
              {headers.map((h, idx) => (
                <option key={idx} value={idx}>
                  {h}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      {dataRowsPreview.length > 0 && showPreview && (
        <div className="overflow-x-auto rounded border border-slate-200 bg-white">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-slate-50 text-[#5F717E]">
              <tr>
                {headers.map((h, i) => (
                  <th key={i} className="px-2 py-1 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataRowsPreview.map((r, ri) => (
                <tr key={ri}>
                  {headers.map((_, ci) => (
                    <td key={ci} className="max-w-[160px] truncate px-2 py-1 text-slate-600">
                      {r[ci] ?? ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onAnalyze}
          disabled={analyzing}
          className="rounded-lg bg-[#0C3A5E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#071A2B] disabled:opacity-50"
        >
          {analyzing ? 'Cruzando con catálogo...' : 'Analizar y cruzar con catálogo'}
        </button>
      </div>
    </div>
  );
}
