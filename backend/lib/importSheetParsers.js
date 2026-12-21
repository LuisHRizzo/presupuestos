import * as xlsx from 'xlsx';
import {
  buildHeaderIndexMap,
  detectProviderFromWorkbook,
  findHeaderRow,
  fixMojibake,
  parseFlexibleNumber,
  parseIntSafe,
  suggestMappingFromHeaders,
} from './importWorkbookUtils.js';

function parseWithMapping(
  data,
  { headerRowIndex = 0, mapping, defaultMarca = '', defaultIva = 21 },
) {
  const productos = [];
  const start = Math.max(0, Number(headerRowIndex) + 1);

  for (let i = start; i < data.length; i++) {
    const row = data[i];
    if (!Array.isArray(row) || row.length === 0) continue;

    const getCell = (colIdx) =>
      colIdx !== null && colIdx !== undefined && colIdx >= 0 ? row[colIdx] : '';

    const rawCodigo = fixMojibake(getCell(mapping.codigo));
    const rawDesc = fixMojibake(getCell(mapping.descripcion));

    if (!rawCodigo && !rawDesc) continue;
    const codigoLower = rawCodigo.toLowerCase();
    if (
      codigoLower === 'código' ||
      codigoLower === 'codigo' ||
      codigoLower === 'part number' ||
      codigoLower === 'sku'
    ) {
      continue;
    }

    const codigo = rawCodigo || `GEN-${i}`;
    const descripcion = rawDesc || codigo;
    const marca =
      mapping.marca != null ? fixMojibake(getCell(mapping.marca)) || defaultMarca : defaultMarca;
    const categoria =
      mapping.categoria != null ? fixMojibake(getCell(mapping.categoria)) || null : null;

    const costoBaseUsd =
      mapping.costoBaseUsd != null ? parseFlexibleNumber(getCell(mapping.costoBaseUsd)) : 0;
    const precioGremio =
      mapping.precioGremio != null ? parseFlexibleNumber(getCell(mapping.precioGremio)) : 0;
    const precioPmp =
      mapping.precioPmp != null ? parseFlexibleNumber(getCell(mapping.precioPmp)) : 0;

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
      codigo: headerIndices['código'] ?? headerIndices['codigo'] ?? 0,
      descripcion: headerIndices['descripción'] ?? headerIndices['descripcion'] ?? 2,
      marca: headerIndices['marca'] ?? 3,
      categoria: headerIndices['categoría'] ?? headerIndices['categoria'] ?? null,
      costoBaseUsd: headerIndices['partner'] ?? 4,
      precioGremio: headerIndices['gremio'] ?? 5,
      precioPmp: headerIndices['pmp'] ?? 6,
      iva: headerIndices['iva'] ?? 7,
      stockTotal: headerIndices['total'] ?? 14,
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
    const cells = row.map((c) => String(c).trim().toLowerCase());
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
      codigo: headerIndices['part number'] ?? headerIndices['part no'] ?? 0,
      descripcion:
        headerIndices['description'] ??
        headerIndices['descripción'] ??
        headerIndices['descripcion'] ??
        1,
      marca: null,
      categoria: headerIndices['category'] ?? headerIndices['categoría'] ?? null,
      costoBaseUsd: headerIndices['price'] ?? headerIndices['precio'] ?? headerIndices['pvp'] ?? 2,
      precioGremio: null,
      precioPmp: null,
      iva: headerIndices['iva'] ?? null,
      stockTotal: headerIndices['stock'] ?? headerIndices['qty'] ?? null,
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
    const cells = row.map((c) => String(c).trim().toLowerCase());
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
      codigo: headerIndices['sku'] ?? 0,
      descripcion:
        headerIndices['name'] ??
        headerIndices['nombre'] ??
        headerIndices['descripcion'] ??
        headerIndices['descripción'] ??
        1,
      marca: headerIndices['brand'] ?? headerIndices['marca'] ?? null,
      categoria: headerIndices['category'] ?? headerIndices['categoría'] ?? null,
      costoBaseUsd: headerIndices['price'] ?? headerIndices['precio'] ?? 2,
      precioGremio: null,
      precioPmp: null,
      iva: headerIndices['iva'] ?? null,
      stockTotal: headerIndices['stock'] ?? null,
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

export function extractProductsFromWorkbook(
  workbook,
  { proveedor, selectedSheets, columnMapping } = {},
) {
  const resolvedProvider = proveedor || detectProviderFromWorkbook(workbook);
  const sheetNames =
    Array.isArray(selectedSheets) && selectedSheets.length > 0
      ? workbook.SheetNames.filter((name) => selectedSheets.includes(name))
      : workbook.SheetNames;

  const byCode = new Map();
  const errors = [];
  let totalRows = 0;

  for (const sheetName of sheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    let productos;

    if (columnMapping) {
      const sheetConfig = columnMapping[sheetName] || columnMapping;
      const mapping = sheetConfig.mapping || sheetConfig;
      const data = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      const headerRowIndex = sheetConfig.headerRowIndex ?? findHeaderRow(data);
      productos = parseWithMapping(data, { headerRowIndex, mapping });
    } else {
      switch (resolvedProvider) {
        case 'BIGDIPPER':
          productos = parseBigDipper(sheet);
          break;
        case 'HIKVISION':
          productos = parseHikvision(sheet);
          break;
        case 'ACUBOX':
          productos = parseAcubox(sheet);
          break;
        default:
          productos = parseGenerico(sheet);
          break;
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
