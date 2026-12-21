import * as xlsx from 'xlsx';

export function parseFlexibleNumber(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;

  let str = String(val).trim();
  if (!str) return 0;

  // Quitar símbolos de moneda, %, espacios y texto
  str = str.replace(/[^0-9.,-]/g, '');
  if (!str) return 0;

  const hasComma = str.includes(',');
  const hasDot = str.includes('.');

  if (hasComma && hasDot) {
    // El último separador indica el decimal: 1.234,56 -> AR/EU | 1,234.56 -> US
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = str.split(',');
    // Si tiene 1 coma y <= 2 decimales (o >3 dígitos tras coma), es decimal: 1250,50
    if (parts.length === 2 && parts[1].length !== 3) {
      str = str.replace(',', '.');
    } else if (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3) {
      // Ambiguo tipo "1,200" (miles US) vs "1,234" -> asumimos miles si son 3 dígitos exactos
      str = str.replace(',', '');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = str.split('.');
    // Múltiples puntos tipo "1.234.567" son separadores de miles
    if (parts.length > 2) {
      str = str.replace(/\./g, '');
    }
  }

  const parsed = parseFloat(str);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseIntSafe(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Math.round(val) || 0;
  const parsed = parseInt(String(val).replace(/[^0-9-]/g, ''), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function detectProviderFromWorkbook(workbook) {
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const data = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    for (const row of data.slice(0, 25)) {
      if (!Array.isArray(row)) continue;
      const cells = row.map((c) => String(c).trim().toLowerCase());

      if (cells.includes('código') || cells.includes('codigo')) return 'BIGDIPPER';
      if (cells.includes('part number') || cells.includes('part no')) return 'HIKVISION';
      if (cells.includes('sku')) return 'ACUBOX';
    }
  }
  return 'GENERICO';
}

const COLUMN_SYNONYMS = {
  codigo: ['código', 'codigo', 'code', 'part number', 'part no', 'sku', 'id', 'ref', 'referencia'],
  descripcion: [
    'descripción',
    'descripcion',
    'description',
    'nombre',
    'name',
    'detalle',
    'producto',
  ],
  marca: ['marca', 'brand', 'fabricante'],
  categoria: ['categoría', 'categoria', 'rubro', 'category', 'linea', 'línea'],
  costoBaseUsd: [
    'partner',
    'precio partner',
    'costo',
    'price',
    'precio',
    'pvp',
    'valor',
    'precio usd',
  ],
  precioGremio: ['gremio', 'precio gremio'],
  precioPmp: ['pmp', 'precio pmp', 'publico', 'público'],
  iva: ['iva', 'iva %', 'alicuota', 'alícuota'],
  stockTotal: ['total', 'stock', 'qty', 'cantidad', 'disponible'],
};

export function findHeaderRow(rows) {
  for (let i = 0; i < Math.min(25, rows.length); i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const cells = row.map((c) => String(c).trim().toLowerCase());
    if (
      cells.includes('código') ||
      cells.includes('codigo') ||
      cells.includes('part number') ||
      cells.includes('part no') ||
      cells.includes('sku')
    ) {
      return i;
    }
  }
  for (let i = 0; i < Math.min(20, rows.length); i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const nonEmpty = row.filter((c) => String(c).trim() !== '');
    if (nonEmpty.length >= 3) return i;
  }
  return 0;
}

export function suggestMappingFromHeaders(headers) {
  const normalized = headers.map((h) =>
    String(h || '')
      .trim()
      .toLowerCase()
      .replace(' %', ''),
  );
  const mapping = {};

  for (const [field, synonyms] of Object.entries(COLUMN_SYNONYMS)) {
    let foundIdx = null;
    for (const syn of synonyms) {
      const idx = normalized.findIndex((h) => h === syn);
      if (idx !== -1) {
        foundIdx = idx;
        break;
      }
    }
    mapping[field] = foundIdx;
  }
  return mapping;
}

export function readWorkbookFromFile(buffer, filename = 'archivo.xlsx') {
  if (String(filename).toLowerCase().endsWith('.csv')) {
    const rawText = buffer.toString('utf8').replace(/^\uFEFF/, '');
    const sample = rawText.split(/\r?\n/).slice(0, 10).join('\n');
    const counts = {
      ';': (sample.match(/;/g) || []).length,
      ',': (sample.match(/,/g) || []).length,
      '\t': (sample.match(/\t/g) || []).length,
    };
    const delimiter = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || ',';
    return xlsx.read(rawText, { type: 'string', FS: delimiter, raw: true });
  }
  return xlsx.read(buffer, { type: 'buffer' });
}

export function previewWorkbook(buffer, filename = 'archivo.xlsx') {
  const workbook = readWorkbookFromFile(buffer, filename);
  const detectedProvider = detectProviderFromWorkbook(workbook);
  const sheets = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const data = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (!data || data.length === 0) continue;

    const headerRowIndex = findHeaderRow(data);
    const rawHeaders = Array.isArray(data[headerRowIndex]) ? data[headerRowIndex] : [];
    const headers = rawHeaders.map((h, idx) => {
      const text = String(h ?? '').trim();
      return text || `Columna ${idx + 1}`;
    });

    const dataRows = data
      .slice(headerRowIndex + 1)
      .filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''));

    if (headers.length === 0 && dataRows.length === 0) continue;

    const sampleRows = dataRows.slice(0, 5).map((row) => headers.map((_, idx) => row[idx] ?? ''));

    sheets.push({
      sheetName,
      headerRowIndex,
      headers,
      rowCount: dataRows.length,
      sampleRows,
      suggestedMapping: suggestMappingFromHeaders(headers),
    });
  }

  return { filename, detectedProvider, sheets };
}

export function buildHeaderIndexMap(headerRow) {
  const map = {};
  headerRow.forEach((colName, index) => {
    const key = String(colName).trim().toLowerCase().replace(' %', '');
    if (key) map[key] = index;
  });
  return map;
}

export function fixMojibake(str) {
  if (!str) return '';
  const s = String(str);
  if (!/[ÃÂâ]/.test(s)) return s.trim();
  try {
    const decoded = Buffer.from(s, 'latin1').toString('utf8');
    if (!decoded.includes('\uFFFD')) return decoded.trim();
  } catch {
    /* fallback */
  }
  return s.trim();
}
