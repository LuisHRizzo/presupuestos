import prisma from './prisma.js';
import { getEffectiveQuoteItems, round2 } from './pricing.js';
import { DEFAULT_PHASES, estimateHoursFromServiceItem } from './projectHelpers.js';
import { syncDefaultProjectCommissions } from './commissionHelpers.js';

function materialKey(item) {
  if (item?.productId) return `PID:${item.productId}`;
  const code = String(item?.codigo || '')
    .trim()
    .toUpperCase();
  const desc = String(item?.descripcion || '')
    .trim()
    .toUpperCase();
  return `DESC:${code}::${desc}`;
}

export function buildMissingProjectMaterials(
  effectiveItems,
  existingMaterials,
  productProviderMap,
  supplierMap,
) {
  const existingKeys = new Set((existingMaterials || []).map(materialKey));
  const toCreate = [];

  for (const item of effectiveItems || []) {
    const key = materialKey(item);
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);

    const provName = item.productId ? productProviderMap.get(item.productId) : null;
    const matchedSupplierId = provName
      ? (supplierMap.get(String(provName).trim().toUpperCase()) ?? null)
      : null;

    toCreate.push({
      productId: item.productId ?? null,
      codigo: item.codigo || null,
      descripcion: item.descripcion,
      cantidad: Math.max(parseInt(item.cantidad, 10) || 1, 1),
      unidad: item.unidad || 'u',
      supplierId: matchedSupplierId,
      status: 'PENDIENTE',
    });
  }

  return toCreate;
}

export async function hydrateProjectFromQuote(
  projectId,
  quoteId,
  { importMaterials = true, createDefaultPhases = true, updateBudget = false } = {},
) {
  const [project, quote] = await Promise.all([
    prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
      include: {
        phases: { select: { id: true } },
        materials: { select: { id: true, productId: true, codigo: true, descripcion: true } },
      },
    }),
    prisma.quote.findUnique({
      where: { id: quoteId },
      include: { items: { orderBy: { id: 'asc' } } },
    }),
  ]);

  if (!project) throw new Error('Proyecto no encontrado.');
  if (!quote) throw new Error('Presupuesto no encontrado.');

  const effectiveItems = getEffectiveQuoteItems(quote);
  const effectiveQuoteTotal =
    quote.selectedOptionGroup && !quote.combineOptionTotals
      ? round2(effectiveItems.reduce((acc, it) => acc + (Number(it.totalLinea) || 0), 0))
      : round2(quote.total || 0);

  const serviceHours = round2(
    effectiveItems
      .filter((it) => it.itemType === 'SERVICE')
      .reduce((acc, it) => acc + estimateHoursFromServiceItem(it), 0),
  );

  const nextBudget =
    updateBudget || Number(project.budgetAmount || 0) === 0
      ? effectiveQuoteTotal
      : project.budgetAmount;
  const nextHours =
    Number(project.estimatedHours || 0) === 0 && serviceHours > 0
      ? serviceHours
      : project.estimatedHours;

  await prisma.project.update({
    where: { id: project.id },
    data: {
      quoteId: quote.id,
      budgetAmount: nextBudget,
      estimatedHours: nextHours,
      ...(!project.scope && quote.scope ? { scope: quote.scope } : {}),
      ...(!project.outOfScope && quote.outOfScope ? { outOfScope: quote.outOfScope } : {}),
    },
  });

  let phasesCreated = 0;
  if (createDefaultPhases && project.phases.length === 0) {
    await prisma.projectPhase.createMany({
      data: DEFAULT_PHASES.map((ph) => ({ ...ph, projectId: project.id })),
    });
    phasesCreated = DEFAULT_PHASES.length;
  }

  let materialsAdded = 0;
  if (importMaterials && effectiveItems.length > 0) {
    const productIds = effectiveItems.map((it) => it.productId).filter(Boolean);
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
    const toCreate = buildMissingProjectMaterials(
      effectiveItems,
      project.materials,
      productProviderMap,
      supplierMap,
    );

    if (toCreate.length > 0) {
      await prisma.projectMaterial.createMany({
        data: toCreate.map((m) => ({ ...m, projectId: project.id })),
      });
      materialsAdded = toCreate.length;
    }
  }

  await syncDefaultProjectCommissions(project.id, { recalculatePending: true });

  return {
    quoteId: quote.id,
    quoteNumero: quote.numero,
    materialsAdded,
    phasesCreated,
    budgetAmount: nextBudget,
    estimatedHours: nextHours,
  };
}
