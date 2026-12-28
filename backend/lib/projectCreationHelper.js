import { z } from 'zod';
import prisma from './prisma.js';
import { getEffectiveQuoteItems, round2 } from './pricing.js';
import {
  CURRENCIES,
  PROJECT_STATUSES,
  estimateHoursFromServiceItem,
  optionalDateSchema,
} from './projectHelpers.js';

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del proyecto es requerido').optional(),
  description: z.string().trim().nullable().optional(),
  status: z.enum(PROJECT_STATUSES).default('PLANIFICACION'),
  clientId: z.coerce.number().int().positive().optional(),
  opportunityId: z.coerce.number().int().positive().nullable().optional(),
  quoteId: z.coerce.number().int().positive().nullable().optional(),
  pmId: z.coerce.number().int().positive().optional(),
  currency: z.enum(CURRENCIES).optional(),
  exchangeRate: z.coerce.number().min(1).max(1000000).nullable().optional(),
  saleMode: z.enum(['IOTEC', 'VENTA_RAPIDA']).optional(),
  budgetAmount: z.coerce.number().min(0).optional(),
  estimatedHours: z.coerce.number().min(0).optional(),
  iibbRatePct: z.coerce.number().min(0).max(20).optional(),
  gananciasRatePct: z.coerce.number().min(0).max(60).optional(),
  scope: z.string().trim().nullable().optional(),
  outOfScope: z.string().trim().nullable().optional(),
  startDate: optionalDateSchema,
  targetEndDate: optionalDateSchema,
  createDefaultPhases: z.boolean().default(true),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2).optional(),
  description: z.string().trim().nullable().optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  pmId: z.coerce.number().int().positive().optional(),
  currency: z.enum(CURRENCIES).optional(),
  exchangeRate: z.coerce.number().min(1).max(1000000).nullable().optional(),
  saleMode: z.enum(['IOTEC', 'VENTA_RAPIDA']).optional(),
  budgetAmount: z.coerce.number().min(0).optional(),
  estimatedHours: z.coerce.number().min(0).optional(),
  iibbRatePct: z.coerce.number().min(0).max(20).optional(),
  gananciasRatePct: z.coerce.number().min(0).max(60).optional(),
  scope: z.string().trim().nullable().optional(),
  outOfScope: z.string().trim().nullable().optional(),
  startDate: optionalDateSchema,
  targetEndDate: optionalDateSchema,
  actualEndDate: optionalDateSchema,
});

export async function resolveProjectCreationInputs(data) {
  let sourceQuote = null;
  if (data.quoteId) {
    sourceQuote = await prisma.quote.findUnique({
      where: { id: data.quoteId },
      include: { items: true },
    });
    if (!sourceQuote) return { errorStatus: 404, errorMessage: 'Presupuesto no encontrado.' };
  }

  let sourceOpportunity = null;
  const targetOppId = data.opportunityId ?? sourceQuote?.opportunityId ?? null;
  if (targetOppId) {
    sourceOpportunity = await prisma.opportunity.findUnique({
      where: { id: targetOppId },
      include: {
        quotes: {
          orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
          include: { items: true },
        },
      },
    });
    if (!sourceOpportunity) return { errorStatus: 404, errorMessage: 'Oportunidad no encontrada.' };

    if (!sourceQuote && sourceOpportunity.quotes.length > 0) {
      sourceQuote =
        sourceOpportunity.quotes.find((q) => q.status === 'APPROVED') ||
        sourceOpportunity.quotes[0];
    }
  }

  const resolvedClientId =
    data.clientId || sourceQuote?.clientId || sourceOpportunity?.clientId || null;
  if (!resolvedClientId) {
    return { errorStatus: 400, errorMessage: 'El cliente es requerido para crear el proyecto.' };
  }

  const resolvedName =
    data.name || sourceQuote?.projectName || sourceOpportunity?.title || 'Proyecto sin título';
  const resolvedCurrency =
    data.currency || sourceQuote?.currency || sourceOpportunity?.currency || 'USD';
  const effectiveItems = sourceQuote ? getEffectiveQuoteItems(sourceQuote) : [];
  const effectiveQuoteTotal =
    sourceQuote?.selectedOptionGroup && !sourceQuote?.combineOptionTotals
      ? round2(effectiveItems.reduce((acc, it) => acc + (Number(it.totalLinea) || 0), 0))
      : (sourceQuote?.total ?? null);

  const resolvedBudget =
    data.budgetAmount !== undefined
      ? round2(data.budgetAmount)
      : round2(effectiveQuoteTotal ?? sourceOpportunity?.estimatedAmount ?? 0);
  const resolvedScope = data.scope !== undefined ? data.scope : (sourceQuote?.scope ?? null);
  const resolvedOutOfScope =
    data.outOfScope !== undefined ? data.outOfScope : (sourceQuote?.outOfScope ?? null);

  let resolvedEstimatedHours = data.estimatedHours ?? 0;
  const materialsToCreate = [];

  if (effectiveItems.length) {
    if (data.estimatedHours === undefined) {
      resolvedEstimatedHours = round2(
        effectiveItems
          .filter((it) => it.itemType === 'SERVICE')
          .reduce((acc, it) => acc + estimateHoursFromServiceItem(it), 0),
      );
    }

    const productIds = effectiveItems.map((it) => it.productId).filter((pid) => Boolean(pid));
    const [products, suppliers] = await Promise.all([
      productIds.length > 0
        ? prisma.product.findMany({
            where: { id: { in: productIds } },
            select: { id: true, proveedor: true },
          })
        : Promise.resolve([]),
      prisma.supplier.findMany({
        where: { activo: true },
        select: { id: true, nombre: true },
      }),
    ]);

    const productProviderMap = new Map(products.map((p) => [p.id, p.proveedor]));
    const supplierMap = new Map(suppliers.map((s) => [s.nombre.trim().toUpperCase(), s.id]));

    for (const item of effectiveItems) {
      const provName = item.productId ? productProviderMap.get(item.productId) : null;
      const matchedSupplierId = provName
        ? (supplierMap.get(String(provName).trim().toUpperCase()) ?? null)
        : null;
      materialsToCreate.push({
        productId: item.productId ?? null,
        codigo: item.codigo || null,
        descripcion: item.descripcion,
        cantidad: item.cantidad || 1,
        unidad: item.unidad || 'u',
        supplierId: matchedSupplierId,
        status: 'PENDIENTE',
      });
    }
  }

  return {
    sourceQuote,
    targetOppId,
    resolvedClientId,
    resolvedName,
    resolvedCurrency,
    resolvedBudget,
    resolvedScope,
    resolvedOutOfScope,
    resolvedEstimatedHours,
    materialsToCreate,
  };
}
