import prisma from './prisma.js';
import { calcLinePricing, canViewRealCosts, round2 } from './pricing.js';

export function computeQuoteLinesAndTotals({
  resolvedItems,
  referenceMarkupPct = 30,
  sellerMarkupPct = 0,
  currency = 'USD',
  exchangeRate = 1,
}) {
  let subtotal = 0;
  let totalIva = 0;
  let total = 0;

  const items = resolvedItems.map((item) => {
    const itemRefPct =
      item.referenceMarkupPct !== null && item.referenceMarkupPct !== undefined
        ? Number(item.referenceMarkupPct)
        : referenceMarkupPct;

    const pricing = calcLinePricing({
      costoBaseUsd: item.costoBaseUsd,
      referenceMarkupPct: itemRefPct,
      sellerMarkupPct,
      exchangeRate,
      currency,
      ivaPct: item.ivaPct,
      cantidad: item.cantidad,
      descuentoPct: item.descuentoPct,
    });

    const lineIvaTotal = round2(pricing.totalLinea - pricing.subtotal);
    subtotal = round2(subtotal + pricing.subtotal);
    totalIva = round2(totalIva + lineIvaTotal);
    total = round2(total + pricing.totalLinea);

    return {
      itemType: item.itemType,
      productId: item.productId ?? null,
      serviceId: item.serviceId ?? null,
      codigo: item.codigo,
      descripcion: item.descripcion,
      marca: item.marca ?? null,
      unidad: item.unidad ?? null,
      optionGroup: item.optionGroup ? String(item.optionGroup).trim() : null,
      costoBaseUsd: round2(item.costoBaseUsd),
      referenceMarkupPct:
        item.referenceMarkupPct !== null && item.referenceMarkupPct !== undefined
          ? round2(item.referenceMarkupPct)
          : null,
      precioReferenciaUsd: pricing.precioReferenciaUsd,
      precioUnitario: pricing.precioUnitario,
      descuentoPct: round2(item.descuentoPct ?? 0),
      ivaPct: round2(item.ivaPct ?? 21),
      ivaAmount: pricing.ivaAmount,
      cantidad: item.cantidad,
      subtotal: pricing.subtotal,
      totalLinea: pricing.totalLinea,
    };
  });

  return { items, subtotal, totalIva, total };
}

export function sanitizeQuoteForRole(quote, role) {
  if (!quote) return null;

  const items = Array.isArray(quote.items) ? quote.items : [];
  const totalCostoUsd = round2(
    items.reduce((acc, i) => acc + (Number(i.costoBaseUsd) || 0) * (i.cantidad || 1), 0),
  );
  const totalReferenciaUsd = round2(
    items.reduce((acc, i) => acc + (Number(i.precioReferenciaUsd) || 0) * (i.cantidad || 1), 0),
  );

  if (canViewRealCosts(role)) {
    return {
      ...quote,
      internalMetrics: {
        totalCostoUsd,
        totalReferenciaUsd,
      },
    };
  }

  const { referenceMarkupPct: _hiddenRef, ...restQuote } = quote;
  return {
    ...restQuote,
    items: items.map(
      ({ costoBaseUsd: _hiddenCost, referenceMarkupPct: _hiddenItemRef, ...restItem }) => restItem,
    ),
  };
}

export function sanitizePublicQuote(quote, companyConfig = {}) {
  if (!quote) return null;

  const items = (quote.items || []).map((item) => ({
    id: item.id,
    itemType: item.itemType,
    codigo: item.codigo,
    descripcion: item.descripcion,
    marca: item.marca,
    unidad: item.unidad,
    optionGroup: item.optionGroup,
    precioUnitario: item.precioUnitario,
    descuentoPct: item.descuentoPct,
    ivaPct: item.ivaPct,
    ivaAmount: item.ivaAmount,
    cantidad: item.cantidad,
    subtotal: item.subtotal,
    totalLinea: item.totalLinea,
  }));

  return {
    numero: quote.numero,
    version: quote.version,
    status: quote.status,
    documentType: quote.documentType || 'PRESUPUESTO',
    modalidad: quote.modalidad,
    currency: quote.currency,
    exchangeRate: quote.exchangeRate,
    projectName: quote.projectName,
    projectDescription: quote.projectDescription,
    objectives: quote.objectives ?? null,
    scope: quote.scope,
    outOfScope: quote.outOfScope,
    solution: quote.solution,
    paymentTerms: quote.paymentTerms ?? null,
    deliveryTime: quote.deliveryTime ?? null,
    warrantyTerms: quote.warrantyTerms ?? null,
    combineOptionTotals: Boolean(quote.combineOptionTotals),
    selectedOptionGroup: quote.selectedOptionGroup ?? null,
    proposalData: quote.proposalData,
    offerLetter: quote.offerLetter,
    notes: quote.notes,
    validUntil: quote.validUntil,
    subtotal: quote.subtotal,
    totalIva: quote.totalIva,
    total: quote.total,
    createdAt: quote.createdAt,
    client: quote.client
      ? {
          nombre: quote.client.nombre,
          cuit: quote.client.cuit,
          direccion: quote.client.direccion,
          telefono: quote.client.telefono,
          email: quote.client.email,
        }
      : null,
    agente: quote.user
      ? {
          nombre: quote.user.nombre,
          email: quote.user.email,
        }
      : null,
    company: {
      companyName: companyConfig.companyName || 'IOTEK SOLUCIONES S.A.',
      companyTagline:
        companyConfig.companyTagline || 'Soluciones en Seguridad, Control de Accesos y Domótica',
      companyCuit: companyConfig.companyCuit || '30-71830403-9',
      companyAddress:
        companyConfig.companyAddress || 'Ciudad Autónoma de Buenos Aires, República Argentina',
    },
    items,
  };
}

export function canAccessQuote(quote, user) {
  return canViewRealCosts(user.role) || quote.userId === user.id;
}

export async function generateNextQuoteNumber(tx) {
  const year = new Date().getFullYear();
  const prefix = `IOT-${year}-`;
  const last = await tx.quote.findFirst({
    where: { numero: { startsWith: prefix } },
    orderBy: { numero: 'desc' },
    select: { numero: true },
  });

  let nextSeq = 1;
  if (last?.numero) {
    const seqPart = parseInt(last.numero.slice(prefix.length), 10);
    if (!Number.isNaN(seqPart)) nextSeq = seqPart + 1;
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

export function deriveCostFromRoleInput(item, userRole, refPct) {
  const isPrivileged = canViewRealCosts(userRole);
  if (isPrivileged && item.costoBaseUsd !== undefined) {
    return item.costoBaseUsd;
  }
  if (item.precioReferenciaUsd !== undefined) {
    const factor = 1 + (Number(refPct) || 0) / 100;
    return factor > 0 ? round2(item.precioReferenciaUsd / factor) : item.precioReferenciaUsd;
  }
  if (isPrivileged) return 0;
  return 0;
}

export async function resolveInputItems(inputItems, userRole, refPct) {
  const productIds = [
    ...new Set(
      inputItems.filter((i) => i.itemType === 'PRODUCT' && i.productId).map((i) => i.productId),
    ),
  ];
  const serviceIds = [
    ...new Set(
      inputItems.filter((i) => i.itemType === 'SERVICE' && i.serviceId).map((i) => i.serviceId),
    ),
  ];

  const [products, services] = await Promise.all([
    productIds.length > 0 ? prisma.product.findMany({ where: { id: { in: productIds } } }) : [],
    serviceIds.length > 0 ? prisma.serviceItem.findMany({ where: { id: { in: serviceIds } } }) : [],
  ]);

  const productMap = new Map(products.map((p) => [p.id, p]));
  const serviceMap = new Map(services.map((s) => [s.id, s]));

  return inputItems.map((item, idx) => {
    if (item.itemType === 'PRODUCT') {
      if (!item.productId) {
        throw new Error(`Ítem #${idx + 1}: productId es requerido para tipo PRODUCT.`);
      }
      const prod = productMap.get(item.productId);
      if (!prod) {
        throw new Error(`Ítem #${idx + 1}: producto ID ${item.productId} no encontrado.`);
      }
      return {
        itemType: 'PRODUCT',
        productId: prod.id,
        serviceId: null,
        codigo: prod.codigo,
        descripcion: item.descripcion || prod.descripcion,
        marca: prod.marca,
        unidad: item.unidad || 'unidad',
        optionGroup: item.optionGroup ?? null,
        costoBaseUsd: prod.costoBaseUsd,
        referenceMarkupPct: canViewRealCosts(userRole) ? (item.referenceMarkupPct ?? null) : null,
        ivaPct: item.ivaPct ?? prod.iva ?? 21,
        descuentoPct: item.descuentoPct ?? 0,
        cantidad: item.cantidad || 1,
      };
    }

    if (item.itemType === 'SERVICE') {
      if (item.serviceId) {
        const srv = serviceMap.get(item.serviceId);
        if (!srv) {
          throw new Error(`Ítem #${idx + 1}: servicio ID ${item.serviceId} no encontrado.`);
        }
        const resolvedCost =
          srv.costoBaseUsd > 0 ? srv.costoBaseUsd : deriveCostFromRoleInput(item, userRole, refPct);

        return {
          itemType: 'SERVICE',
          productId: null,
          serviceId: srv.id,
          codigo: srv.codigo,
          descripcion: item.descripcion || srv.descripcion,
          marca: null,
          unidad: item.unidad || srv.unidad,
          optionGroup: item.optionGroup ?? null,
          costoBaseUsd: resolvedCost,
          referenceMarkupPct: canViewRealCosts(userRole) ? (item.referenceMarkupPct ?? null) : null,
          ivaPct: item.ivaPct ?? srv.iva ?? 21,
          descuentoPct: item.descuentoPct ?? 0,
          cantidad: item.cantidad || 1,
        };
      }

      if (!item.descripcion) {
        throw new Error(`Ítem #${idx + 1}: descripción requerida para servicio manual.`);
      }
      return {
        itemType: 'SERVICE',
        productId: null,
        serviceId: null,
        codigo: item.codigo || 'SRV',
        descripcion: item.descripcion,
        marca: null,
        unidad: item.unidad || 'servicio',
        optionGroup: item.optionGroup ?? null,
        costoBaseUsd: deriveCostFromRoleInput(item, userRole, refPct),
        referenceMarkupPct: canViewRealCosts(userRole) ? (item.referenceMarkupPct ?? null) : null,
        ivaPct: item.ivaPct ?? 21,
        descuentoPct: item.descuentoPct ?? 0,
        cantidad: item.cantidad || 1,
      };
    }

    // EXTRA
    if (!item.descripcion) {
      throw new Error(`Ítem #${idx + 1}: descripción requerida para extra.`);
    }
    return {
      itemType: 'EXTRA',
      productId: null,
      serviceId: null,
      codigo: item.codigo || 'EXTRA',
      descripcion: item.descripcion,
      marca: item.marca || null,
      unidad: item.unidad || 'unidad',
      optionGroup: item.optionGroup ?? null,
      costoBaseUsd: deriveCostFromRoleInput(item, userRole, refPct),
      referenceMarkupPct: canViewRealCosts(userRole) ? (item.referenceMarkupPct ?? null) : null,
      ivaPct: item.ivaPct ?? 21,
      descuentoPct: item.descuentoPct ?? 0,
      cantidad: item.cantidad || 1,
    };
  });
}
