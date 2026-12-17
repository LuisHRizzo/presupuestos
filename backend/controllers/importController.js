import * as xlsx from 'xlsx';
import prisma from '../lib/prisma.js';

// ─────────────────────────────────────────────
// UTILIDADES DE PARSEO
// ─────────────────────────────────────────────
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

function parseIntSafe(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Math.round(val) || 0;
  const parsed = parseInt(String(val).replace(/[^0-9-]/g, ''), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

// ─────────────────────────────────────────────
// DETECCIÓN DE PROVEEDOR Y HEADERS
// ─────────────────────────────────────────────
export function detectProviderFromWorkbook(workbook) {
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const data = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    for (const row of data.slice(0, 25)) {
      if (!Array.isArray(row)) continue;
      const cells = row.map(c => String(c).trim().toLowerCase());

      if (cells.includes('código') || cells.includes('codigo')) return 'BIGDIPPER';
      if (cells.includes('part number') || cells.includes('part no')) return 'HIKVISION';
      if (cells.includes('sku')) return 'ACUBOX';
    }
  }
  return 'GENERICO';
}

const COLUMN_SYNONYMS = {
  codigo:       ['código', 'codigo', 'code', 'part number', 'part no', 'sku', 'id', 'ref', 'referencia'],
  descripcion:  ['descripción', 'descripcion', 'description', 'nombre', 'name', 'detalle', 'producto'],
  marca:        ['marca', 'brand', 'fabricante'],
  categoria:    ['categoría', 'categoria', 'rubro', 'category', 'linea', 'línea'],
  costoBaseUsd: ['partner', 'precio partner', 'costo', 'price', 'precio', 'pvp', 'valor', 'precio usd'],
  precioGremio: ['gremio', 'precio gremio'],
  precioPmp:    ['pmp', 'precio pmp', 'publico', 'público'],
  iva:          ['iva', 'iva %', 'alicuota', 'alícuota'],
  stockTotal:   ['total', 'stock', 'qty', 'cantidad', 'disponible'],
};

function findHeaderRow(rows) {
  for (let i = 0; i < Math.min(25, rows.length); i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const cells = row.map(c => String(c).trim().toLowerCase());
    if (
      cells.includes('código') || cells.includes('codigo') ||
      cells.includes('part number') || cells.includes('part no') ||
      cells.includes('sku')
    ) {
      return i;
    }
  }
  for (let i = 0; i < Math.min(20, rows.length); i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const nonEmpty = row.filter(c => String(c).trim() !== '');
    if (nonEmpty.length >= 3) return i;
  }
  return 0;
}

function suggestMappingFromHeaders(headers) {
  const normalized = headers.map(h => String(h || '').trim().toLowerCase().replace(' %', ''));
  const mapping = {};

  for (const [field, synonyms] of Object.entries(COLUMN_SYNONYMS)) {
    let foundIdx = null;
    for (const syn of synonyms) {
      const idx = normalized.findIndex(h => h === syn);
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

// ─────────────────────────────────────────────
// PREVIEW WORKBOOK (PASO 1)
// ─────────────────────────────────────────────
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
      .filter(r => Array.isArray(r) && r.some(c => String(c ?? '').trim() !== ''));

    if (headers.length === 0 && dataRows.length === 0) continue;

    const sampleRows = dataRows.slice(0, 5).map(row =>
      headers.map((_, idx) => row[idx] ?? '')
    );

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

// ─────────────────────────────────────────────
// PARSERS POR PROVEEDOR Y MAPEO MANUAL
// ─────────────────────────────────────────────
function buildHeaderIndexMap(headerRow) {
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

function parseWithMapping(data, { headerRowIndex = 0, mapping, defaultMarca = '', defaultIva = 21 }) {
  const productos = [];
  const start = Math.max(0, Number(headerRowIndex) + 1);

  for (let i = start; i < data.length; i++) {
    const row = data[i];
    if (!Array.isArray(row) || row.length === 0) continue;

    const getCell = (colIdx) => (colIdx !== null && colIdx !== undefined && colIdx >= 0 ? row[colIdx] : '');

    const rawCodigo = fixMojibake(getCell(mapping.codigo));
    const rawDesc   = fixMojibake(getCell(mapping.descripcion));

    if (!rawCodigo && !rawDesc) continue;
    const codigoLower = rawCodigo.toLowerCase();
    if (codigoLower === 'código' || codigoLower === 'codigo' || codigoLower === 'part number' || codigoLower === 'sku') {
      continue;
    }

    const codigo = rawCodigo || `GEN-${i}`;
    const descripcion = rawDesc || codigo;
    const marca = mapping.marca != null ? fixMojibake(getCell(mapping.marca)) || defaultMarca : defaultMarca;
    const categoria = mapping.categoria != null ? fixMojibake(getCell(mapping.categoria)) || null : null;

    const costoBaseUsd = mapping.costoBaseUsd != null ? parseFlexibleNumber(getCell(mapping.costoBaseUsd)) : 0;
    const precioGremio = mapping.precioGremio != null ? parseFlexibleNumber(getCell(mapping.precioGremio)) : 0;
    const precioPmp    = mapping.precioPmp    != null ? parseFlexibleNumber(getCell(mapping.precioPmp))    : 0;

    let iva = defaultIva;
    if (mapping.iva != null) {
      const parsedIva = parseFlexibleNumber(getCell(mapping.iva));
      if (parsedIva > 0 || String(getCell(mapping.iva)).trim() === '0') {
        iva = parsedIva;
      }
    }

    const stockTotal = mapping.stockTotal != null ? parseIntSafe(getCell(mapping.stockTotal)) : 0;

    productos.push({
      codigo,
      descripcion,
      marca,
      categoria,
      costoBaseUsd,
      precioGremio,
      precioPmp,
      iva,
      stockTotal,
    });
  }

  return productos;
}

function parseBigDipper(sheet) {
  const data = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  let headerRowIndex = -1;
  let headerIndices = {};

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (!Array.isArray(row)) continue;
    const firstCell = String(row[0]).trim().toLowerCase();
    if (firstCell === 'código' || firstCell === 'codigo') {
      headerRowIndex = i;
      headerIndices = buildHeaderIndexMap(row);
      break;
    }
  }
  if (headerRowIndex === -1) return [];

  return parseWithMapping(data, {
    headerRowIndex,
    mapping: {
      codigo:       headerIndices['código'] ?? headerIndices['codigo'] ?? 0,
      descripcion:  headerIndices['descripción'] ?? headerIndices['descripcion'] ?? 2,
      marca:        headerIndices['marca'] ?? 3,
      categoria:    headerIndices['categoría'] ?? headerIndices['categoria'] ?? null,
      costoBaseUsd: headerIndices['partner'] ?? 4,
      precioGremio: headerIndices['gremio'] ?? 5,
      precioPmp:    headerIndices['pmp'] ?? 6,
      iva:          headerIndices['iva'] ?? 7,
      stockTotal:   headerIndices['total'] ?? 14,
    },
  });
}

function parseHikvision(sheet) {
  const data = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  let headerRowIndex = -1;
  let headerIndices = {};

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (!Array.isArray(row)) continue;
    const cells = row.map(c => String(c).trim().toLowerCase());
    if (cells.includes('part number') || cells.includes('part no')) {
      headerRowIndex = i;
      headerIndices = buildHeaderIndexMap(row);
      break;
    }
  }
  if (headerRowIndex === -1) return [];

  return parseWithMapping(data, {
    headerRowIndex,
    defaultMarca: 'Hikvision',
    mapping: {
      codigo:       headerIndices['part number'] ?? headerIndices['part no'] ?? 0,
      descripcion:  headerIndices['description'] ?? headerIndices['descripción'] ?? headerIndices['descripcion'] ?? 1,
      marca:        null,
      categoria:    headerIndices['category'] ?? headerIndices['categoría'] ?? null,
      costoBaseUsd: headerIndices['price'] ?? headerIndices['precio'] ?? headerIndices['pvp'] ?? 2,
      precioGremio: null,
      precioPmp:    null,
      iva:          headerIndices['iva'] ?? null,
      stockTotal:   headerIndices['stock'] ?? headerIndices['qty'] ?? null,
    },
  });
}

function parseAcubox(sheet) {
  const data = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  let headerRowIndex = -1;
  let headerIndices = {};

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (!Array.isArray(row)) continue;
    const cells = row.map(c => String(c).trim().toLowerCase());
    if (cells.includes('sku')) {
      headerRowIndex = i;
      headerIndices = buildHeaderIndexMap(row);
      break;
    }
  }
  if (headerRowIndex === -1) return [];

  return parseWithMapping(data, {
    headerRowIndex,
    defaultMarca: 'Acubox',
    mapping: {
      codigo:       headerIndices['sku'] ?? 0,
      descripcion:  headerIndices['name'] ?? headerIndices['nombre'] ?? headerIndices['descripcion'] ?? headerIndices['descripción'] ?? 1,
      marca:        headerIndices['brand'] ?? headerIndices['marca'] ?? null,
      categoria:    headerIndices['category'] ?? headerIndices['categoría'] ?? null,
      costoBaseUsd: headerIndices['price'] ?? headerIndices['precio'] ?? 2,
      precioGremio: null,
      precioPmp:    null,
      iva:          headerIndices['iva'] ?? null,
      stockTotal:   headerIndices['stock'] ?? null,
    },
  });
}

function parseGenerico(sheet) {
  const data = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  if (!data || data.length === 0) return [];
  const headerRowIndex = findHeaderRow(data);
  const headers = Array.isArray(data[headerRowIndex]) ? data[headerRowIndex] : [];
  const suggested = suggestMappingFromHeaders(headers);

  if (suggested.codigo === null && suggested.descripcion === null) return [];

  return parseWithMapping(data, {
    headerRowIndex,
    mapping: suggested,
  });
}

export function extractProductsFromWorkbook(workbook, { proveedor, selectedSheets, columnMapping } = {}) {
  const resolvedProvider = proveedor || detectProviderFromWorkbook(workbook);
  const sheetNames = Array.isArray(selectedSheets) && selectedSheets.length > 0
    ? workbook.SheetNames.filter(name => selectedSheets.includes(name))
    : workbook.SheetNames;

  const byCode = new Map();
  const errors = [];
  let totalRows = 0;

  for (const sheetName of sheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    let productos = [];

    if (columnMapping) {
      const sheetConfig = columnMapping[sheetName] || columnMapping;
      const mapping = sheetConfig.mapping || sheetConfig;
      const data = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      const headerRowIndex = sheetConfig.headerRowIndex ?? findHeaderRow(data);
      productos = parseWithMapping(data, { headerRowIndex, mapping });
    } else {
      switch (resolvedProvider) {
        case 'BIGDIPPER': productos = parseBigDipper(sheet); break;
        case 'HIKVISION': productos = parseHikvision(sheet); break;
        case 'ACUBOX':    productos = parseAcubox(sheet);    break;
        default:          productos = parseGenerico(sheet);  break;
      }
    }

    totalRows += productos.length;
    for (const p of productos) {
      if (!p.codigo) {
        errors.push(`Hoja ${sheetName}: fila sin código omitida`);
        continue;
      }
      byCode.set(p.codigo, p);
    }
  }

  return {
    proveedor: resolvedProvider,
    totalRows,
    products: Array.from(byCode.values()),
    errors,
  };
}

// ─────────────────────────────────────────────
// PERSISTENCIA EN LOTES
// ─────────────────────────────────────────────
export async function processImport(file, userId = null, options = {}) {
  const workbook = readWorkbookFromFile(file.buffer, file.originalname);
  const extracted = extractProductsFromWorkbook(workbook, options);
  const proveedor = extracted.proveedor;

  const batch = await prisma.importBatch.create({
    data: {
      filename: file.originalname,
      status: 'PROCESSING',
      proveedor,
      totalRows: extracted.totalRows,
      userId,
    },
  });

  if (proveedor) {
    const existingSupplier = await prisma.supplier.findFirst({
      where: { nombre: { equals: proveedor, mode: 'insensitive' } },
    });
    if (!existingSupplier) {
      await prisma.supplier.create({ data: { nombre: proveedor } });
    }
  }

  const now = new Date();
  const errors = [...extracted.errors];
  let productosUpdated = 0;

  try {
    const CHUNK_SIZE = 100;
    for (let i = 0; i < extracted.products.length; i += CHUNK_SIZE) {
      const chunk = extracted.products.slice(i, i + CHUNK_SIZE);
      try {
        await prisma.$transaction(
          chunk.map((p) =>
            prisma.product.upsert({
              where: { codigo: p.codigo },
              update: {
                descripcion:   p.descripcion,
                marca:         p.marca || null,
                categoria:     p.categoria || null,
                proveedor,
                costoBaseUsd:  p.costoBaseUsd ?? 0,
                precioGremio:  p.precioGremio || null,
                precioPmp:     p.precioPmp || null,
                iva:           p.iva ?? 21,
                stockTotal:    p.stockTotal ?? 0,
                activo:        true,
                priceUpdatedAt: now,
                importBatchId: batch.id,
              },
              create: {
                codigo:        p.codigo,
                descripcion:   p.descripcion,
                marca:         p.marca || null,
                categoria:     p.categoria || null,
                proveedor,
                costoBaseUsd:  p.costoBaseUsd ?? 0,
                precioGremio:  p.precioGremio || null,
                precioPmp:     p.precioPmp || null,
                iva:           p.iva ?? 21,
                stockTotal:    p.stockTotal ?? 0,
                activo:        true,
                priceUpdatedAt: now,
                importBatchId: batch.id,
              },
            })
          )
        );
        productosUpdated += chunk.length;
      } catch (chunkErr) {
        // Fallback fila a fila dentro del chunk fallido para aislar el error
        for (const p of chunk) {
          try {
            await prisma.product.upsert({
              where: { codigo: p.codigo },
              update: {
                descripcion:   p.descripcion,
                marca:         p.marca || null,
                categoria:     p.categoria || null,
                proveedor,
                costoBaseUsd:  p.costoBaseUsd ?? 0,
                precioGremio:  p.precioGremio || null,
                precioPmp:     p.precioPmp || null,
                iva:           p.iva ?? 21,
                stockTotal:    p.stockTotal ?? 0,
                activo:        true,
                priceUpdatedAt: now,
                importBatchId: batch.id,
              },
              create: {
                codigo:        p.codigo,
                descripcion:   p.descripcion,
                marca:         p.marca || null,
                categoria:     p.categoria || null,
                proveedor,
                costoBaseUsd:  p.costoBaseUsd ?? 0,
                precioGremio:  p.precioGremio || null,
                precioPmp:     p.precioPmp || null,
                iva:           p.iva ?? 21,
                stockTotal:    p.stockTotal ?? 0,
                activo:        true,
                priceUpdatedAt: now,
                importBatchId: batch.id,
              },
            });
            productosUpdated++;
          } catch (rowErr) {
            errors.push(`Código ${p.codigo}: ${rowErr.message}`);
          }
        }
      }
    }

    await prisma.importBatch.update({
      where: { id: batch.id },
      data: {
        status: 'SUCCESS',
        updatedCount: productosUpdated,
        errorCount: errors.length,
        errorsJson: errors.length ? JSON.stringify(errors.slice(0, 50)) : null,
      },
    });
  } catch (error) {
    await prisma.importBatch.update({
      where: { id: batch.id },
      data: {
        status: 'FAILED',
        updatedCount: productosUpdated,
        errorCount: errors.length + 1,
        errorsJson: JSON.stringify([...errors.slice(0, 49), error.message]),
      },
    });
    throw error;
  }

  return {
    success: true,
    batchId: batch.id,
    proveedor,
    stats: {
      totalRows: extracted.totalRows,
      productosUpdated,
      proveedor,
      errors,
    },
  };
}

// ─────────────────────────────────────────────
// HANDLERS HTTP
// ─────────────────────────────────────────────
export async function previewImport(req, res) {
  if (!req.file) return res.status(400).json({ error: 'No se subió ningún archivo.' });
  try {
    const preview = previewWorkbook(req.file.buffer, req.file.originalname);
    res.json(preview);
  } catch (error) {
    console.error('Error previsualizando Excel:', error);
    res.status(500).json({ error: 'Error leyendo el archivo Excel: ' + error.message });
  }
}

export async function commitImport(req, res) {
  if (!req.file) return res.status(400).json({ error: 'No se subió ningún archivo.' });
  try {
    let selectedSheets;
    let columnMapping;

    if (req.body?.selectedSheets) {
      selectedSheets = typeof req.body.selectedSheets === 'string'
        ? JSON.parse(req.body.selectedSheets)
        : req.body.selectedSheets;
    }
    if (req.body?.columnMapping) {
      columnMapping = typeof req.body.columnMapping === 'string'
        ? JSON.parse(req.body.columnMapping)
        : req.body.columnMapping;
    }

    const result = await processImport(req.file, req.user.id, {
      proveedor: req.body?.proveedor || undefined,
      selectedSheets,
      columnMapping,
    });
    res.json(result);
  } catch (error) {
    console.error('Error importando Excel:', error);
    res.status(500).json({ error: 'Error procesando archivo: ' + error.message });
  }
}

export async function listImportBatches(req, res) {
  try {
    const batches = await prisma.importBatch.findMany({
      take: 30,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, nombre: true, email: true } },
      },
    });
    res.json(batches);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
