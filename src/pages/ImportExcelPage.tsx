import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import { SupplierSelect } from '../components/SupplierSelect';
import type { ImportBatch, ImportPreviewResponse } from '../types';

const MAPPING_FIELDS = [
  { key: 'codigo', label: 'Código / SKU *' },
  { key: 'descripcion', label: 'Descripción *' },
  { key: 'costoBaseUsd', label: 'Costo Base USD *' },
  { key: 'marca', label: 'Marca' },
  { key: 'iva', label: 'IVA %' },
  { key: 'stockTotal', label: 'Stock' },
];

export function ImportExcelPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [proveedor, setProveedor] = useState('');
  const [selectedSheets, setSelectedSheets] = useState<string[]>([]);
  const [mappings, setMappings] = useState<Record<string, Record<string, number | null>>>({});
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [resultMsg, setResultMsg] = useState('');
  const [error, setError] = useState('');

  const loadBatches = async () => {
    const res = await api.get<ImportBatch[]>('/api/import/batches');
    setBatches(res);
  };

  useEffect(() => {
    loadBatches();
  }, []);

  const handleFileSelect = async (selected: File | null) => {
    if (!selected) return;
    setFile(selected);
    setPreview(null);
    setResultMsg('');
    setError('');
    setLoadingPreview(true);

    try {
      const fd = new FormData();
      fd.append('file', selected);
      const res = await api.post<ImportPreviewResponse>('/api/import/preview', fd);
      setPreview(res);
      setProveedor(res.detectedProvider);
      setSelectedSheets(res.sheets.map((s) => s.sheetName));

      const initialMappings: Record<string, Record<string, number | null>> = {};
      res.sheets.forEach((s) => {
        initialMappings[s.sheetName] = { ...s.suggestedMapping };
      });
      setMappings(initialMappings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error leyendo el archivo');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleCommit = async () => {
    if (!file || !preview) return;
    setCommitting(true);
    setError('');
    setResultMsg('');

    try {
      const columnMapping: Record<
        string,
        { headerRowIndex: number; mapping: Record<string, number | null> }
      > = {};
      preview.sheets
        .filter((s) => selectedSheets.includes(s.sheetName))
        .forEach((s) => {
          columnMapping[s.sheetName] = {
            headerRowIndex: s.headerRowIndex,
            mapping: mappings[s.sheetName] || s.suggestedMapping,
          };
        });

      const fd = new FormData();
      fd.append('file', file);
      fd.append('proveedor', proveedor);
      fd.append('selectedSheets', JSON.stringify(selectedSheets));
      fd.append('columnMapping', JSON.stringify(columnMapping));

      const res = await api.post<{
        batchId: number;
        stats: { productosUpdated: number; errors: string[] };
      }>('/api/import/commit', fd);

      setResultMsg(
        `Lote #${res.batchId} importado: ${res.stats.productosUpdated} productos actualizados (${res.stats.errors.length} errores).`,
      );
      setPreview(null);
      setFile(null);
      loadBatches();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error importando productos');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#112240]">
          Importar Lista de Precios (Excel / CSV)
        </h1>
        <p className="text-sm text-slate-500">
          Autodetección de proveedor (BigDipper, Hikvision, Acubox) y mapeo manual de columnas.
        </p>
      </div>

      {/* Upload Box */}
      <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white p-8 text-center transition hover:border-[#00a3e0] hover:bg-sky-50/30">
        <Upload className="mb-2 h-8 w-8 text-[#00a3e0]" />
        <span className="text-sm font-semibold text-slate-700">
          {loadingPreview ? 'Analizando archivo...' : 'Seleccioná un archivo .xls, .xlsx o .csv'}
        </span>
        <span className="mt-1 text-xs text-slate-400">
          Primero verás una vista previa antes de impactar la base de datos.
        </span>
        <input
          type="file"
          accept=".xls,.xlsx,.csv,text/csv"
          className="hidden"
          onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
        />
      </label>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {resultMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {resultMsg}
        </div>
      )}

      {/* Preview y Mapeo */}
      {preview && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-[#00a3e0]" />
              <div>
                <div className="font-semibold text-[#112240]">{preview.filename}</div>
                <div className="text-xs text-slate-500">
                  {preview.sheets.length} hoja(s) detectada(s)
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <SupplierSelect value={proveedor} onChange={setProveedor} className="w-44" />
              <button
                onClick={handleCommit}
                disabled={committing || selectedSheets.length === 0}
                className="rounded-lg bg-[#112240] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a335d] disabled:opacity-50"
              >
                {committing ? 'Importando...' : 'Confirmar Importación'}
              </button>
            </div>
          </div>

          {preview.sheets.map((sheet) => {
            const checked = selectedSheets.includes(sheet.sheetName);
            const sheetMap = mappings[sheet.sheetName] || {};

            return (
              <div
                key={sheet.sheetName}
                className="space-y-3 rounded-lg border border-slate-200 p-4"
              >
                <label className="flex items-center gap-2 font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      setSelectedSheets((prev) =>
                        e.target.checked
                          ? [...prev, sheet.sheetName]
                          : prev.filter((n) => n !== sheet.sheetName),
                      );
                    }}
                  />
                  {sheet.sheetName}
                  <span className="text-xs font-normal text-slate-500">
                    ({sheet.rowCount} filas)
                  </span>
                </label>

                {checked && (
                  <>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                      {MAPPING_FIELDS.map((f) => (
                        <div key={f.key}>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                            {f.label}
                          </label>
                          <select
                            value={sheetMap[f.key] ?? ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? null : Number(e.target.value);
                              setMappings((prev) => ({
                                ...prev,
                                [sheet.sheetName]: {
                                  ...(prev[sheet.sheetName] || {}),
                                  [f.key]: val,
                                },
                              }));
                            }}
                            className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                          >
                            <option value="">-- Ignorar --</option>
                            {sheet.headers.map((h, idx) => (
                              <option key={idx} value={idx}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>

                    <div className="overflow-x-auto rounded border border-slate-100">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            {sheet.headers.map((h, idx) => (
                              <th key={idx} className="px-2 py-1.5 font-medium">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {sheet.sampleRows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {sheet.headers.map((_, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="max-w-[160px] truncate px-2 py-1 text-slate-600"
                                >
                                  {String(row[cIdx] ?? '')}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Historial de Lotes */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-[#112240]">
          Últimas Importaciones
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Archivo</th>
                <th className="px-4 py-2.5">Proveedor</th>
                <th className="px-4 py-2.5">Actualizados</th>
                <th className="px-4 py-2.5">Errores</th>
                <th className="px-4 py-2.5">Usuario</th>
                <th className="px-4 py-2.5">Fecha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {batches.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-2.5 font-medium text-slate-800">{b.filename}</td>
                  <td className="px-4 py-2.5">{b.proveedor || '-'}</td>
                  <td className="px-4 py-2.5 font-semibold text-emerald-700">{b.updatedCount}</td>
                  <td className="px-4 py-2.5 text-rose-600">{b.errorCount}</td>
                  <td className="px-4 py-2.5 text-slate-500">{b.user?.nombre || '-'}</td>
                  <td className="px-4 py-2.5 text-slate-500">{formatDate(b.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
