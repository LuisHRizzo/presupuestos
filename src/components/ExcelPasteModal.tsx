import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardPaste, AlertTriangle, Upload, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatMoney, round2 } from '../lib/format';
import { SupplierSelect } from './SupplierSelect';
import type { Product, Supplier } from '../types';

export interface PastedQuoteLine {
  itemType: 'PRODUCT' | 'EXTRA';
  productId?: number | null;
  codigo: string;
  descripcion: string;
  marca?: string | null;
  costoBaseUsd?: number;
  precioReferenciaUsd: number;
  ivaPct: number;
  cantidad: number;
}

interface ExcelPasteModalProps {
  isPrivileged: boolean;
  referenceMarkupPct: number;
  knownProviders: string[];
  onClose: () => void;
  onConfirm: (lines: PastedQuoteLine[]) => void;
}

interface ParsedRowPreview {
  rowIndex: number;
  codigo: string;
  descripcion: string;
  cantidad: number;
  precio: number;
  ivaPct: number;
  matchedProduct: Product | null;
  saveToCatalog: boolean;
  updateInCatalog: boolean;
  proveedor: string;
}

type DelimiterMode = 'auto' | '\t' | ';' | ',';

function parseFlexNum(raw: string | undefined): number {
  if (!raw) return 0;
  let s = String(raw).trim().replace(/[^0-9.,-]/g, '');
  if (!s) return 0;
  if (s.includes(',') && s.includes('.')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.')
      ? s.replace(/\./g, '').replace(',', '.')
      : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    const parts = s.split(',');
    s = parts.length === 2 && parts[1].length !== 3 ? s.replace(',', '.') : s.replace(/,/g, '');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 8).join('\n');
  const counts = [
    { d: '\t', n: (sample.match(/\t/g) || []).length },
    { d: ';', n: (sample.match(/;/g) || []).length },
    { d: ',', n: (sample.match(/,/g) || []).length },
  ].sort((a, b) => b.n - a.n);
  return counts[0]?.n > 0 ? counts[0].d : '\t';
}

/**
 * Parser RFC-4180 para TSV / CSV: soporta comillas dobles, comillas escapadas ("")
 * y saltos de línea dentro de celdas copiadas desde Excel.
 */
function parseDelimitedText(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some(c => c !== '')) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some(c => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some(c => c !== '')) rows.push(row);

  return rows;
}

function guessColumnsFromRows(rows: string[][]) {
  if (rows.length === 0) return null;
  const firstLower = rows[0].map(c => c.toLowerCase().replace(' %', '').trim());

  const findIdx = (syns: string[]) => firstLower.findIndex(c => syns.includes(c));
  const codeIdx = findIdx(['código', 'codigo', 'code', 'sku', 'part number', 'part no', 'ref']);
  const descIdx = findIdx(['descripción', 'descripcion', 'description', 'nombre', 'detalle', 'producto']);
  const qtyIdx = findIdx(['cantidad', 'cant', 'cant.', 'qty', 'unidades']);
  const priceIdx = findIdx(['precio', 'price', 'costo', 'valor', 'pvp', 'partner', 'precio usd']);
  const ivaIdx = findIdx(['iva', 'alicuota', 'alícuota']);

  const looksLikeHeader =
    codeIdx !== -1 || descIdx !== -1 || qtyIdx !== -1 || priceIdx !== -1;

  if (looksLikeHeader) {
    return {
      hasHeader: true,
      colCode: codeIdx,
      colDesc: descIdx,
      colQty: qtyIdx,
      colPrice: priceIdx,
      colIva: ivaIdx,
    };
  }

  const colCount = rows[0].length;
  if (colCount === 2) {
    return { hasHeader: false, colCode: 0, colDesc: -1, colQty: 1, colPrice: -1, colIva: -1 };
  }
  if (colCount === 3) {
    return { hasHeader: false, colCode: 0, colDesc: 1, colQty: 2, colPrice: -1, colIva: -1 };
  }
  return { hasHeader: false, colCode: 0, colDesc: 1, colQty: 2, colPrice: 3, colIva: colCount > 4 ? 4 : -1 };
}

export function ExcelPasteModal({
  isPrivileged,
  referenceMarkupPct,
  knownProviders,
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
      hasHeader && first[i] ? first[i] : `Columna ${i + 1}`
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
      .map(r => (colCode >= 0 ? String(r[colCode] || '').trim() : ''))
      .filter(Boolean);

    setAnalyzing(true);
    try {
      let foundMap: Record<string, Product> = {};
      if (codes.length > 0) {
        const res = await api.post<{ found: Record<string, Product> }>(
          '/api/products/lookup-codes',
          { codes }
        );
        foundMap = res.found || {};
      }

      const preview: ParsedRowPreview[] = dataRows
        .map((r, idx) => {
          const codigo = colCode >= 0 ? String(r[colCode] || '').trim() : '';
          const descripcion = colDesc >= 0 ? String(r[colDesc] || '').trim() : '';
          const cantidad = Math.max(Math.round(parseFlexNum(colQty >= 0 ? r[colQty] : '1')) || 1, 1);
          const precio = parseFlexNum(colPrice >= 0 ? r[colPrice] : '0');
          const ivaParsed = colIva >= 0 ? parseFlexNum(r[colIva]) : 21;
          const ivaPct = ivaParsed > 0 || (colIva >= 0 && String(r[colIva]).trim() === '0') ? ivaParsed : 21;
          const matchedProduct = codigo ? foundMap[codigo.toUpperCase()] ?? null : null;

          return {
            rowIndex: idx + 1,
            codigo: codigo || `EXT-${idx + 1}`,
            descripcion: matchedProduct?.descripcion || descripcion || codigo || 'Ítem sin descripción',
            cantidad,
            precio,
            ivaPct,
            matchedProduct,
            saveToCatalog: false,
            updateInCatalog: false,
            proveedor: matchedProduct?.proveedor || defaultProvider,
          };
        })
        .filter(r => r.descripcion || r.codigo);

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
      const resultLines: PastedQuoteLine[] = [];

      for (const row of analyzedRows) {
        if (row.matchedProduct) {
          let productToUse = row.matchedProduct;

          if (isPrivileged && row.updateInCatalog) {
            const patchPayload: Record<string, unknown> = {
              proveedor: row.proveedor || row.matchedProduct.proveedor || 'MANUAL',
              refreshPriceTimestamp: true,
            };
            if (row.precio > 0) {
              patchPayload.costoBaseUsd = row.precio;
            }
            productToUse = await api.patch<Product>(
              `/api/products/${row.matchedProduct.id}`,
              patchPayload
            );
          }

          resultLines.push({
            itemType: 'PRODUCT',
            productId: productToUse.id,
            codigo: productToUse.codigo,
            descripcion: productToUse.descripcion,
            marca: productToUse.marca,
            costoBaseUsd: productToUse.costoBaseUsd,
            precioReferenciaUsd: productToUse.precioReferenciaUsd,
            ivaPct: productToUse.iva ?? 21,
            cantidad: row.cantidad,
          });
          continue;
        }

        if (isPrivileged && row.saveToCatalog) {
          const autoCode =
            row.codigo && !row.codigo.startsWith('EXT-')
              ? row.codigo
              : `MAN-${Date.now().toString().slice(-5)}-${row.rowIndex}`;

          const created = await api.post<Product>('/api/products', {
            codigo: autoCode,
            descripcion: row.descripcion,
            proveedor: row.proveedor || 'MANUAL',
            costoBaseUsd: row.precio,
            iva: row.ivaPct,
            stockTotal: 0,
          });

          resultLines.push({
            itemType: 'PRODUCT',
            productId: created.id,
            codigo: created.codigo,
            descripcion: created.descripcion,
            marca: created.marca,
            costoBaseUsd: created.costoBaseUsd,
            precioReferenciaUsd: created.precioReferenciaUsd,
            ivaPct: created.iva ?? 21,
            cantidad: row.cantidad,
          });
          continue;
        }

        resultLines.push({
          itemType: 'EXTRA',
          codigo: row.codigo || 'EXTRA',
          descripcion: row.descripcion,
          costoBaseUsd: isPrivileged ? row.precio : undefined,
          precioReferenciaUsd: isPrivileged
            ? round2(row.precio * (1 + referenceMarkupPct / 100))
            : row.precio,
          ivaPct: row.ivaPct,
          cantidad: row.cantidad,
        });
      }

      onConfirm(resultLines);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando ítems nuevos en catálogo');
    } finally {
      setSaving(false);
    }
  };

  const delimiterLabel =
    activeDelimiter === '\t' ? 'TAB (Excel)' : activeDelimiter === ';' ? 'Punto y coma (;)' : 'Coma (,)';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071A2B]/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ClipboardPaste className="h-5 w-5 text-[#29A8DC]" />
            <div>
              <h3 className="text-lg font-bold text-[#071A2B]">Pegar desde Excel o cargar CSV</h3>
              <p className="text-xs text-[#5F717E]">
                Pegá celdas con Ctrl+V (soporta saltos de línea dentro de celdas) o subí un archivo .csv.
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
                onChange={e => handleCsvUpload(e.target.files?.[0] || null)}
              />
            </label>

            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-[#5F717E]">Separador:</span>
              <select
                value={delimiterMode}
                onChange={e => {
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
            onChange={e => applyRawText(e.target.value)}
            placeholder="Pegá aquí desde Excel o CSV (ej: Código;Descripción;Cantidad;Precio)..."
            className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs outline-none focus:border-[#29A8DC]"
          />

          {maxCols > 0 && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F3F6F8] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#071A2B]">
                  <input
                    type="checkbox"
                    checked={hasHeader}
                    onChange={e => {
                      setHasHeader(e.target.checked);
                      setAnalyzedRows(null);
                    }}
                  />
                  La primera fila son encabezados ({parsedRows.length} fila/s detectada/s)
                </label>
                {isPrivileged && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-[#5F717E]">Proveedor por defecto:</span>
                    <SupplierSelect
                      value={defaultProvider}
                      onChange={setDefaultProvider}
                      suppliers={suppliers}
                      onSupplierCreated={s => setSuppliers(prev => [...prev, s])}
                      className="w-44"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {[
                  { label: 'Col. Código', val: colCode, set: setColCode },
                  { label: 'Col. Descripción', val: colDesc, set: setColDesc },
                  { label: 'Col. Cantidad', val: colQty, set: setColQty },
                  {
                    label: isPrivileged ? 'Col. Costo USD' : 'Col. Precio Ref USD',
                    val: colPrice,
                    set: setColPrice,
                  },
                  { label: 'Col. IVA %', val: colIva, set: setColIva },
                ].map(cfg => (
                  <div key={cfg.label}>
                    <label className="mb-1 block text-[11px] font-semibold text-[#5F717E]">
                      {cfg.label}
                    </label>
                    <select
                      value={cfg.val}
                      onChange={e => {
                        cfg.set(Number(e.target.value));
                        setAnalyzedRows(null);
                      }}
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

              {/* Mini vista previa de columnas detectadas */}
              {dataRowsPreview.length > 0 && !analyzedRows && (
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
                  onClick={handleAnalyze}
                  disabled={analyzing}
                  className="rounded-lg bg-[#0C3A5E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#071A2B] disabled:opacity-50"
                >
                  {analyzing ? 'Cruzando con catálogo...' : 'Analizar y cruzar con catálogo'}
                </button>
              </div>
            </div>
          )}

          {analyzedRows && (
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
                  {analyzedRows.map((r, idx) => (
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
                                  onChange={e =>
                                    setAnalyzedRows(prev =>
                                      prev
                                        ? prev.map((x, i) =>
                                            i === idx ? { ...x, saveToCatalog: e.target.checked } : x
                                          )
                                        : prev
                                    )
                                  }
                                />
                                Guardar
                              </label>
                              {r.saveToCatalog && (
                                <SupplierSelect
                                  value={r.proveedor}
                                  onChange={val =>
                                    setAnalyzedRows(prev =>
                                      prev
                                        ? prev.map((x, i) =>
                                            i === idx ? { ...x, proveedor: val } : x
                                          )
                                        : prev
                                    )
                                  }
                                  suppliers={suppliers}
                                  onSupplierCreated={s => setSuppliers(prev => [...prev, s])}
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
                                  onChange={e =>
                                    setAnalyzedRows(prev =>
                                      prev
                                        ? prev.map((x, i) =>
                                            i === idx ? { ...x, updateInCatalog: e.target.checked } : x
                                          )
                                        : prev
                                    )
                                  }
                                />
                                Actualizar
                              </label>
                              {r.updateInCatalog && (
                                <SupplierSelect
                                  value={r.proveedor}
                                  onChange={val =>
                                    setAnalyzedRows(prev =>
                                      prev
                                        ? prev.map((x, i) =>
                                            i === idx ? { ...x, proveedor: val } : x
                                          )
                                        : prev
                                    )
                                  }
                                  suppliers={suppliers}
                                  onSupplierCreated={s => setSuppliers(prev => [...prev, s])}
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
