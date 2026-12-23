import prisma from '../lib/prisma.js';
import {
  detectProviderFromWorkbook,
  fixMojibake,
  parseFlexibleNumber,
  previewWorkbook,
  readWorkbookFromFile,
} from '../lib/importWorkbookUtils.js';
import { extractProductsFromWorkbook } from '../lib/importSheetParsers.js';

export {
  detectProviderFromWorkbook,
  extractProductsFromWorkbook,
  fixMojibake,
  parseFlexibleNumber,
  previewWorkbook,
  readWorkbookFromFile,
};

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
  const resolvedProveedor = String(proveedor || 'GENERICO').trim() || 'GENERICO';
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
              where: {
                codigo_proveedor: {
                  codigo: p.codigo,
                  proveedor: resolvedProveedor,
                },
              },
              update: {
                descripcion: p.descripcion,
                marca: p.marca || null,
                categoria: p.categoria || null,
                proveedor: resolvedProveedor,
                costoBaseUsd: p.costoBaseUsd ?? 0,
                precioGremio: p.precioGremio || null,
                precioPmp: p.precioPmp || null,
                iva: p.iva ?? 21,
                stockTotal: p.stockTotal ?? 0,
                activo: true,
                priceUpdatedAt: now,
                importBatchId: batch.id,
              },
              create: {
                codigo: p.codigo,
                descripcion: p.descripcion,
                marca: p.marca || null,
                categoria: p.categoria || null,
                proveedor: resolvedProveedor,
                costoBaseUsd: p.costoBaseUsd ?? 0,
                precioGremio: p.precioGremio || null,
                precioPmp: p.precioPmp || null,
                iva: p.iva ?? 21,
                stockTotal: p.stockTotal ?? 0,
                activo: true,
                priceUpdatedAt: now,
                importBatchId: batch.id,
              },
            }),
          ),
        );
        productosUpdated += chunk.length;
      } catch {
        // Fallback fila a fila dentro del chunk fallido para aislar el error
        for (const p of chunk) {
          try {
            await prisma.product.upsert({
              where: {
                codigo_proveedor: {
                  codigo: p.codigo,
                  proveedor: resolvedProveedor,
                },
              },
              update: {
                descripcion: p.descripcion,
                marca: p.marca || null,
                categoria: p.categoria || null,
                proveedor: resolvedProveedor,
                costoBaseUsd: p.costoBaseUsd ?? 0,
                precioGremio: p.precioGremio || null,
                precioPmp: p.precioPmp || null,
                iva: p.iva ?? 21,
                stockTotal: p.stockTotal ?? 0,
                activo: true,
                priceUpdatedAt: now,
                importBatchId: batch.id,
              },
              create: {
                codigo: p.codigo,
                descripcion: p.descripcion,
                marca: p.marca || null,
                categoria: p.categoria || null,
                proveedor: resolvedProveedor,
                costoBaseUsd: p.costoBaseUsd ?? 0,
                precioGremio: p.precioGremio || null,
                precioPmp: p.precioPmp || null,
                iva: p.iva ?? 21,
                stockTotal: p.stockTotal ?? 0,
                activo: true,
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
      selectedSheets =
        typeof req.body.selectedSheets === 'string'
          ? JSON.parse(req.body.selectedSheets)
          : req.body.selectedSheets;
    }
    if (req.body?.columnMapping) {
      columnMapping =
        typeof req.body.columnMapping === 'string'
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
