import { api } from '../../lib/api';
import { round2 } from '../../lib/format';
import type { Product } from '../../types';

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

export interface ParsedRowPreview {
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

export type DelimiterMode = 'auto' | '\t' | ';' | ',';

export function parseFlexNum(raw: string | undefined): number {
  if (!raw) return 0;
  let s = String(raw)
    .trim()
    .replace(/[^0-9.,-]/g, '');
  if (!s) return 0;
  if (s.includes(',') && s.includes('.')) {
    s =
      s.lastIndexOf(',') > s.lastIndexOf('.')
        ? s.replace(/\./g, '').replace(',', '.')
        : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    const parts = s.split(',');
    s = parts.length === 2 && parts[1].length !== 3 ? s.replace(',', '.') : s.replace(/,/g, '');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

export function detectDelimiter(text: string): string {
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
export function parseDelimitedText(text: string, delimiter: string): string[][] {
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
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c !== '')) rows.push(row);

  return rows;
}

export function guessColumnsFromRows(rows: string[][]) {
  if (rows.length === 0) return null;
  const firstLower = rows[0].map((c) => c.toLowerCase().replace(' %', '').trim());

  const findIdx = (syns: string[]) => firstLower.findIndex((c) => syns.includes(c));
  const codeIdx = findIdx(['código', 'codigo', 'code', 'sku', 'part number', 'part no', 'ref']);
  const descIdx = findIdx([
    'descripción',
    'descripcion',
    'description',
    'nombre',
    'detalle',
    'producto',
  ]);
  const qtyIdx = findIdx(['cantidad', 'cant', 'cant.', 'qty', 'unidades']);
  const priceIdx = findIdx(['precio', 'price', 'costo', 'valor', 'pvp', 'partner', 'precio usd']);
  const ivaIdx = findIdx(['iva', 'alicuota', 'alícuota']);

  const looksLikeHeader = codeIdx !== -1 || descIdx !== -1 || qtyIdx !== -1 || priceIdx !== -1;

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
  return {
    hasHeader: false,
    colCode: 0,
    colDesc: 1,
    colQty: 2,
    colPrice: 3,
    colIva: colCount > 4 ? 4 : -1,
  };
}

export async function persistAndBuildPastedLines(
  analyzedRows: ParsedRowPreview[],
  isPrivileged: boolean,
  referenceMarkupPct: number,
): Promise<PastedQuoteLine[]> {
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
          patchPayload,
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

  return resultLines;
}
