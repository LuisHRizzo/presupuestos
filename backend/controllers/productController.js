import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { canViewRealCosts, sanitizeProductForRole } from '../lib/pricing.js';
import { pushProductToDolibarr, runAutoSyncToDolibarr } from '../services/dolibarrService.js';

const ALLOWED_SORT = [
  'codigo',
  'descripcion',
  'costoBaseUsd',
  'stockTotal',
  'priceUpdatedAt',
  'updatedAt',
];

const createProductSchema = z.object({
  codigo: z.string().trim().min(1, 'Código requerido'),
  descripcion: z.string().trim().min(1, 'Descripción requerida'),
  marca: z.string().trim().optional().nullable(),
  categoria: z.string().trim().optional().nullable(),
  proveedor: z.string().trim().optional().nullable(),
  costoBaseUsd: z.coerce.number().min(0).default(0),
  precioGremio: z.coerce.number().min(0).optional().nullable(),
  precioPmp: z.coerce.number().min(0).optional().nullable(),
  iva: z.coerce.number().min(0).max(100).default(21),
  stockTotal: z.coerce.number().int().min(0).default(0),
  upsert: z.boolean().optional(),
});

const updateProductSchema = createProductSchema.partial().extend({
  activo: z.boolean().optional(),
  refreshPriceTimestamp: z.boolean().optional(),
});

async function getPricingConfig() {
  const config = await prisma.systemConfig.findUnique({ where: { id: 1 } });
  return {
    refPct: config?.referenceMarkupPct ?? 30,
    staleDays: config?.priceStaleDays ?? 60,
  };
}

async function ensureSupplierExists(nombre) {
  const clean = String(nombre || '').trim();
  if (!clean) return;
  const existing = await prisma.supplier.findFirst({
    where: { nombre: { equals: clean, mode: 'insensitive' } },
  });
  if (!existing) {
    await prisma.supplier.create({ data: { nombre: clean } });
  }
}

async function getOrCreateManualBatch(userId) {
  const existing = await prisma.importBatch.findFirst({
    where: { filename: 'ALTA_MANUAL', proveedor: 'MANUAL' },
    orderBy: { id: 'desc' },
  });
  if (existing) return existing;

  return prisma.importBatch.create({
    data: {
      filename: 'ALTA_MANUAL',
      proveedor: 'MANUAL',
      status: 'SUCCESS',
      userId: userId ?? null,
    },
  });
}

// ── GET /api/products ──────────────────────────────────
export async function listProducts(req, res) {
  try {
    const q = String(req.query.q || '').trim();
    const proveedor = String(req.query.proveedor || '').trim();
    const marca = String(req.query.marca || '').trim();
    const inStock = req.query.inStock === 'true';
    const staleOnly = req.query.staleOnly === 'true';
    const includeInactive = req.query.includeInactive === 'true' && canViewRealCosts(req.user.role);

    const sortBy = ALLOWED_SORT.includes(req.query.sortBy) ? req.query.sortBy : 'descripcion';
    const sortDir = req.query.sortDir === 'desc' ? 'desc' : 'asc';
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 25, 1), 100);

    const { refPct, staleDays } = await getPricingConfig();
    const cutoffDate = new Date(Date.now() - staleDays * 24 * 60 * 60 * 1000);

    const where = {
      ...(includeInactive ? {} : { activo: true }),
      ...(proveedor ? { proveedor } : {}),
      ...(marca ? { marca } : {}),
      ...(inStock ? { stockTotal: { gt: 0 } } : {}),
      ...(staleOnly ? { priceUpdatedAt: { lt: cutoffDate } } : {}),
      ...(q
        ? {
            OR: [
              { codigo: { contains: q, mode: 'insensitive' } },
              { descripcion: { contains: q, mode: 'insensitive' } },
              { marca: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, products, distinctProveedores, distinctMarcas] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        orderBy: { [sortBy]: sortDir },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.product.findMany({
        where: { activo: true, proveedor: { not: '' } },
        distinct: ['proveedor'],
        select: { proveedor: true },
        orderBy: { proveedor: 'asc' },
      }),
      prisma.product.findMany({
        where: { activo: true, marca: { not: null } },
        distinct: ['marca'],
        select: { marca: true },
        orderBy: { marca: 'asc' },
      }),
    ]);

    res.json({
      items: products.map((p) => sanitizeProductForRole(p, req.user.role, refPct, staleDays)),
      total,
      page,
      pageSize,
      totalPages: Math.max(Math.ceil(total / pageSize), 1),
      filters: {
        proveedores: distinctProveedores.map((x) => x.proveedor).filter(Boolean),
        marcas: distinctMarcas.map((x) => x.marca).filter(Boolean),
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── GET /api/products/search ───────────────────────────
export async function searchProductsHandler(req, res) {
  try {
    const query = String(req.query.q || '').trim();
    if (query.length < 2) return res.json([]);

    const inStock = req.query.inStock === 'true';

    const [{ refPct, staleDays }, products] = await Promise.all([
      getPricingConfig(),
      prisma.product.findMany({
        where: {
          activo: true,
          ...(inStock ? { stockTotal: { gt: 0 } } : {}),
          OR: [
            { descripcion: { contains: query, mode: 'insensitive' } },
            { codigo: { contains: query, mode: 'insensitive' } },
            { marca: { contains: query, mode: 'insensitive' } },
          ],
        },
        take: 25,
        orderBy: { descripcion: 'asc' },
      }),
    ]);

    res.json(products.map((p) => sanitizeProductForRole(p, req.user.role, refPct, staleDays)));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/products/lookup-codes ────────────────────
const lookupSchema = z.object({
  codes: z.array(z.string().trim()).min(1).max(300),
});

export async function lookupProductsByCodes(req, res) {
  try {
    const parsed = lookupSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Lista de códigos inválida (máx 300).' });
    }

    const cleanCodes = [...new Set(parsed.data.codes.map((c) => c.trim()).filter(Boolean))];
    if (cleanCodes.length === 0) return res.json({ found: {} });

    const [{ refPct, staleDays }, products] = await Promise.all([
      getPricingConfig(),
      prisma.product.findMany({
        where: {
          activo: true,
          OR: cleanCodes.map((c) => ({ codigo: { equals: c, mode: 'insensitive' } })),
        },
      }),
    ]);

    const found = {};
    for (const p of products) {
      found[p.codigo.toUpperCase()] = sanitizeProductForRole(p, req.user.role, refPct, staleDays);
    }

    res.json({ found });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/products ─────────────────────────────────
export async function createProduct(req, res) {
  try {
    const parsed = createProductSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const { upsert, ...productInput } = parsed.data;
    const batch = await getOrCreateManualBatch(req.user.id);
    const { refPct, staleDays } = await getPricingConfig();
    const resolvedProvider = (productInput.proveedor || 'MANUAL').trim() || 'MANUAL';
    await ensureSupplierExists(resolvedProvider);

    if (upsert) {
      const existing = await prisma.product.findUnique({
        where: {
          codigo_proveedor: {
            codigo: productInput.codigo,
            proveedor: resolvedProvider,
          },
        },
        select: { id: true },
      });

      const sharedData = {
        descripcion: productInput.descripcion,
        marca: productInput.marca ?? null,
        categoria: productInput.categoria ?? null,
        proveedor: resolvedProvider,
        costoBaseUsd: productInput.costoBaseUsd,
        precioGremio: productInput.precioGremio ?? null,
        precioPmp: productInput.precioPmp ?? null,
        iva: productInput.iva,
        stockTotal: productInput.stockTotal,
        activo: true,
        priceUpdatedAt: new Date(),
        importBatchId: batch.id,
      };

      const product = await prisma.product.upsert({
        where: {
          codigo_proveedor: {
            codigo: productInput.codigo,
            proveedor: resolvedProvider,
          },
        },
        update: sharedData,
        create: {
          codigo: productInput.codigo,
          ...sharedData,
        },
      });

      res.status(existing ? 200 : 201).json({
        ...sanitizeProductForRole(product, req.user.role, refPct, staleDays),
        upsertedAction: existing ? 'updated' : 'created',
      });
      runAutoSyncToDolibarr(`product:${product.id}`, () => pushProductToDolibarr(product.id));
      return;
    }

    const product = await prisma.product.create({
      data: {
        ...productInput,
        proveedor: resolvedProvider,
        priceUpdatedAt: new Date(),
        importBatchId: batch.id,
      },
    });

    res.status(201).json(sanitizeProductForRole(product, req.user.role, refPct, staleDays));
    runAutoSyncToDolibarr(`product:${product.id}`, () => pushProductToDolibarr(product.id));
  } catch (error) {
    if (error.code === 'P2002') {
      const prov = (req.body?.proveedor || 'MANUAL').trim() || 'MANUAL';
      return res.status(409).json({
        error: `Ya existe un producto con código "${req.body.codigo}" para el proveedor "${prov}"`,
      });
    }
    res.status(500).json({ error: error.message });
  }
}

// ── PATCH /api/products/:id ────────────────────────────
export async function updateProduct(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const parsed = updateProductSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const current = await prisma.product.findUnique({ where: { id } });
    if (!current) return res.status(404).json({ error: 'Producto no encontrado.' });

    const { refreshPriceTimestamp, ...updateData } = parsed.data;
    if (updateData.proveedor !== undefined) {
      updateData.proveedor = (updateData.proveedor || 'MANUAL').trim() || 'MANUAL';
      await ensureSupplierExists(updateData.proveedor);
    }
    const priceChanged =
      updateData.costoBaseUsd !== undefined && updateData.costoBaseUsd !== current.costoBaseUsd;

    const { refPct, staleDays } = await getPricingConfig();
    const product = await prisma.product.update({
      where: { id },
      data: {
        ...updateData,
        ...(priceChanged || refreshPriceTimestamp ? { priceUpdatedAt: new Date() } : {}),
      },
    });

    res.json(sanitizeProductForRole(product, req.user.role, refPct, staleDays));
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Producto no encontrado.' });
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Ya existe un producto con ese código y proveedor.' });
    }
    res.status(500).json({ error: error.message });
  }
}

// ── DELETE /api/products/:id ───────────────────────────
export async function deleteProduct(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    await prisma.product.update({
      where: { id },
      data: { activo: false },
    });
    res.json({ success: true });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Producto no encontrado.' });
    res.status(500).json({ error: error.message });
  }
}
