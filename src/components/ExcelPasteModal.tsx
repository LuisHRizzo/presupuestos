import { useEffect, useMemo, useState } from 'react';
import { ClipboardPaste, Upload, X } from 'lucide-react';
import { api } from '../lib/api';
import type { Product, Supplier } from '../types';
import {
  type DelimiterMode,
  type ParsedRowPreview,
  type PastedQuoteLine,
  detectDelimiter,
  guessColumnsFromRows,
  parseDelimitedText,
  parseFlexNum,
  persistAndBuildPastedLines,
} from './excelPaste/parser';
import { AnalyzedRowsTable } from './excelPaste/AnalyzedRowsTable';
import { ColumnMappingPanel } from './excelPaste/ColumnMappingPanel';

export type { PastedQuoteLine };

interface ExcelPasteModalProps {
  isPrivileged: boolean;
  referenceMarkupPct: number;
  knownProviders: string[];
  onClose: () => void;
  onConfirm: (lines: PastedQuoteLine[]) => void;
}

export function ExcelPasteModal({
  isPrivileged,
  referenceMarkupPct,
  onClose,
  onConfirm,
}: ExcelPasteModalProps) {
  const [rawText, setRawText] = useState('');
  const [delimiterMode, setDelimiterMode] = useState<DelimiterMode>('auto');
  const [hasHeader, setHasHeader] = useState(true);
  const [colCode, setColCode] = useState<number>(0);
  const [colDesc, setColDesc] = useState<number>(1);
  const [colQty, setColQty] = useState<number>(2);
  const [colPrice, setColPrice] = useState<number>(3);
  const [colIva, setColIva] = useState<number>(-1);
  const [defaultProvider, setDefaultProvider] = useState('MANUAL');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  useEffect(() => {
    api
      .get<Supplier[]>('/api/suppliers')
      .then(setSuppliers)
      .catch(() => {});
  }, []);

  const [analyzedRows, setAnalyzedRows] = useState<ParsedRowPreview[] | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const activeDelimiter = useMemo(() => {
    if (delimiterMode !== 'auto') return delimiterMode;
    return detectDelimiter(rawText);
  }, [rawText, delimiterMode]);

  const parsedRows = useMemo(() => {
    if (!rawText.trim()) return [] as string[][];
    return parseDelimitedText(rawText, activeDelimiter);
  }, [rawText, activeDelimiter]);

  const applyRawText = (nextText: string, mode: DelimiterMode = delimiterMode) => {
    setRawText(nextText);
    setAnalyzedRows(null);
    const del = mode === 'auto' ? detectDelimiter(nextText) : mode;
    const rows = parseDelimitedText(nextText, del);
    const guess = guessColumnsFromRows(rows);
    if (guess) {
      setHasHeader(guess.hasHeader);
      setColCode(guess.colCode);
      setColDesc(guess.colDesc);
      setColQty(guess.colQty);
      setColPrice(guess.colPrice);
      setColIva(guess.colIva);
    }
  };

  const handleCsvUpload = async (file: File | null) => {
    if (!file) return;
    setError('');
    try {
      const text = await file.text();
      applyRawText(text, 'auto');
    } catch {
      setError('No se pudo leer el archivo CSV.');
    }
  };

  const maxCols = useMemo(() => {
    return parsedRows.reduce((max, r) => Math.max(max, r.length), 0);
  }, [parsedRows]);

  const headers = useMemo(() => {
    if (maxCols === 0) return [];
    const first = parsedRows[0] || [];
    return Array.from({ length: maxCols }, (_, i) =>
      hasHeader && first[i] ? first[i] : `Columna ${i + 1}`,
    );
  }, [parsedRows, maxCols, hasHeader]);

  const dataRowsPreview = useMemo(() => {
    return (hasHeader ? parsedRows.slice(1) : parsedRows).slice(0, 3);
  }, [parsedRows, hasHeader]);

  const handleAnalyze = async () => {
    setError('');
    const dataRows = hasHeader ? parsedRows.slice(1) : parsedRows;
    if (dataRows.length === 0) {
      setError('Pegá al menos una fila con datos o cargá un archivo CSV.');
      return;
    }

    const codes = dataRows
      .map((r) => (colCode >= 0 ? String(r[colCode] || '').trim() : ''))
      .filter(Boolean);

    setAnalyzing(true);
    try {
      let foundMap: Record<string, Product> = {};
      if (codes.length > 0) {
        const res = await api.post<{ found: Record<string, Product> }>(
          '/api/products/lookup-codes',
          { codes },
        );
        foundMap = res.found || {};
      }

      const preview: ParsedRowPreview[] = dataRows
        .map((r, idx) => {
          const codigo = colCode >= 0 ? String(r[colCode] || '').trim() : '';
          const descripcion = colDesc >= 0 ? String(r[colDesc] || '').trim() : '';
          const cantidad = Math.max(
            Math.round(parseFlexNum(colQty >= 0 ? r[colQty] : '1')) || 1,
            1,
          );
          const precio = parseFlexNum(colPrice >= 0 ? r[colPrice] : '0');
          const ivaParsed = colIva >= 0 ? parseFlexNum(r[colIva]) : 21;
          const ivaPct =
            ivaParsed > 0 || (colIva >= 0 && String(r[colIva]).trim() === '0') ? ivaParsed : 21;
          const matchedProduct = codigo ? (foundMap[codigo.toUpperCase()] ?? null) : null;

          return {
            rowIndex: idx + 1,
            codigo: codigo || `EXT-${idx + 1}`,
            descripcion:
              matchedProduct?.descripcion || descripcion || codigo || 'Ítem sin descripción',
            cantidad,
            precio,
            ivaPct,
            matchedProduct,
            saveToCatalog: false,
            updateInCatalog: false,
            proveedor: matchedProduct?.proveedor || defaultProvider,
          };
        })
        .filter((r) => r.descripcion || r.codigo);

      setAnalyzedRows(preview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error analizando filas');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirm = async () => {
    if (!analyzedRows || analyzedRows.length === 0) return;
    setSaving(true);
    setError('');

    try {
      const resultLines = await persistAndBuildPastedLines(
        analyzedRows,
        isPrivileged,
        referenceMarkupPct,
      );
      onConfirm(resultLines);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando ítems nuevos en catálogo');
    } finally {
      setSaving(false);
    }
  };

  const delimiterLabel =
    activeDelimiter === '\t'
      ? 'TAB (Excel)'
      : activeDelimiter === ';'
        ? 'Punto y coma (;)'
        : 'Coma (,)';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071A2B]/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ClipboardPaste className="h-5 w-5 text-[#29A8DC]" />
            <div>
              <h3 className="text-lg font-bold text-[#071A2B]">Pegar desde Excel o cargar CSV</h3>
              <p className="text-xs text-[#5F717E]">
                Pegá celdas con Ctrl+V (soporta saltos de línea dentro de celdas) o subí un archivo
                .csv.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0C3A5E] hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5 text-[#29A8DC]" />
              Cargar archivo .csv / .tsv
              <input
                type="file"
                accept=".csv,.tsv,.txt,text/csv"
                className="hidden"
                onChange={(e) => handleCsvUpload(e.target.files?.[0] || null)}
              />
            </label>

            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-[#5F717E]">Separador:</span>
              <select
                value={delimiterMode}
                onChange={(e) => {
                  const nextMode = e.target.value as DelimiterMode;
                  setDelimiterMode(nextMode);
                  setAnalyzedRows(null);
                }}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
              >
                <option value="auto">Automático ({delimiterLabel})</option>
                <option value={'\t'}>Tabulador (Excel)</option>
                <option value=";">Punto y coma (;)</option>
                <option value=",">Coma (,)</option>
              </select>
            </div>
          </div>

          <textarea
            rows={5}
            value={rawText}
            onChange={(e) => applyRawText(e.target.value)}
            placeholder="Pegá aquí desde Excel o CSV (ej: Código;Descripción;Cantidad;Precio)..."
            className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs outline-none focus:border-[#29A8DC]"
          />

          {maxCols > 0 && (
            <ColumnMappingPanel
              parsedRowCount={parsedRows.length}
              hasHeader={hasHeader}
              isPrivileged={isPrivileged}
              defaultProvider={defaultProvider}
              suppliers={suppliers}
              headers={headers}
              dataRowsPreview={dataRowsPreview}
              showPreview={!analyzedRows}
              analyzing={analyzing}
              colCode={colCode}
              colDesc={colDesc}
              colQty={colQty}
              colPrice={colPrice}
              colIva={colIva}
              onChangeHasHeader={(val) => {
                setHasHeader(val);
                setAnalyzedRows(null);
              }}
              onChangeDefaultProvider={setDefaultProvider}
              onSupplierCreated={(s) => setSuppliers((prev) => [...prev, s])}
              onChangeColCode={(val) => {
                setColCode(val);
                setAnalyzedRows(null);
              }}
              onChangeColDesc={(val) => {
                setColDesc(val);
                setAnalyzedRows(null);
              }}
              onChangeColQty={(val) => {
                setColQty(val);
                setAnalyzedRows(null);
              }}
              onChangeColPrice={(val) => {
                setColPrice(val);
                setAnalyzedRows(null);
              }}
              onChangeColIva={(val) => {
                setColIva(val);
                setAnalyzedRows(null);
              }}
              onAnalyze={handleAnalyze}
            />
          )}

          {analyzedRows && (
            <AnalyzedRowsTable
              rows={analyzedRows}
              isPrivileged={isPrivileged}
              suppliers={suppliers}
              onUpdateRow={(index, patch) =>
                setAnalyzedRows((prev) =>
                  prev ? prev.map((x, i) => (i === index ? { ...x, ...patch } : x)) : prev,
                )
              }
              onSupplierCreated={(s) => setSuppliers((prev) => [...prev, s])}
            />
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!analyzedRows || analyzedRows.length === 0 || saving}
            onClick={handleConfirm}
            className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f95c7] disabled:opacity-50"
          >
            {saving ? 'Procesando...' : `Agregar ${analyzedRows?.length ?? 0} ítems al presupuesto`}
          </button>
        </div>
      </div>
    </div>
  );
}
