export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function canViewRealCosts(role) {
  return role === 'ADMIN' || role === 'PM';
}

export function calcReferencePriceUsd(costoBaseUsd, referenceMarkupPct = 30) {
  const base = Number(costoBaseUsd) || 0;
  const pct = Number(referenceMarkupPct) || 0;
  return round2(base * (1 + pct / 100));
}

export function calcLinePricing({
  costoBaseUsd = 0,
  referenceMarkupPct = 30,
  sellerMarkupPct = 0,
  exchangeRate = 1,
  currency = 'USD',
  ivaPct = 21,
  cantidad = 1,
  descuentoPct = 0,
}) {
  const precioReferenciaUsd = calcReferencePriceUsd(costoBaseUsd, referenceMarkupPct);
  const rate = currency === 'ARS' ? Number(exchangeRate) || 1 : 1;
  const sellerFactor = 1 + (Number(sellerMarkupPct) || 0) / 100;
  const discountFactor = 1 - Math.min(Math.max(Number(descuentoPct) || 0, 0), 100) / 100;

  const precioUnitario = round2(precioReferenciaUsd * sellerFactor * discountFactor * rate);
  const qty = Math.max(parseInt(cantidad, 10) || 1, 1);
  const subtotal = round2(precioUnitario * qty);
  const ivaRate = Math.max(Number(ivaPct) || 0, 0) / 100;
  const ivaAmount = round2(precioUnitario * ivaRate);
  const totalIvaLinea = round2(subtotal * ivaRate);
  const totalLinea = round2(subtotal + totalIvaLinea);

  return {
    precioReferenciaUsd,
    precioUnitario,
    ivaAmount,
    subtotal,
    totalLinea,
  };
}

export function computePriceFreshness(priceUpdatedAt, priceStaleDays = 60) {
  if (!priceUpdatedAt) {
    return { priceUpdatedAt: null, priceAgeDays: 0, isPriceStale: false };
  }
  const updatedMs = new Date(priceUpdatedAt).getTime();
  if (Number.isNaN(updatedMs)) {
    return { priceUpdatedAt: null, priceAgeDays: 0, isPriceStale: false };
  }
  const diffDays = Math.max(0, Math.floor((Date.now() - updatedMs) / (1000 * 60 * 60 * 24)));
  const threshold = Number(priceStaleDays) > 0 ? Number(priceStaleDays) : 60;
  return {
    priceUpdatedAt,
    priceAgeDays: diffDays,
    isPriceStale: diffDays >= threshold,
  };
}

export function sanitizeProductForRole(
  product,
  role,
  referenceMarkupPct = 30,
  priceStaleDays = 60,
) {
  const precioReferenciaUsd = calcReferencePriceUsd(product.costoBaseUsd, referenceMarkupPct);
  const freshness = computePriceFreshness(product.priceUpdatedAt, priceStaleDays);

  const base = {
    id: product.id,
    codigo: product.codigo,
    descripcion: product.descripcion,
    marca: product.marca,
    categoria: product.categoria,
    proveedor: product.proveedor,
    iva: product.iva,
    stockTotal: product.stockTotal,
    activo: product.activo,
    precioReferenciaUsd,
    priceUpdatedAt: freshness.priceUpdatedAt,
    priceAgeDays: freshness.priceAgeDays,
    isPriceStale: freshness.isPriceStale,
    updatedAt: product.updatedAt,
  };

  if (canViewRealCosts(role)) {
    return {
      ...base,
      costoBaseUsd: product.costoBaseUsd,
      precioGremio: product.precioGremio,
      precioPmp: product.precioPmp,
    };
  }

  return base;
}

export function sanitizeServiceForRole(
  service,
  role,
  referenceMarkupPct = 30,
  priceStaleDays = 60,
) {
  const precioReferenciaUsd = calcReferencePriceUsd(service.costoBaseUsd, referenceMarkupPct);
  const freshness = computePriceFreshness(service.priceUpdatedAt, priceStaleDays);

  const base = {
    id: service.id,
    codigo: service.codigo,
    descripcion: service.descripcion,
    tipo: service.tipo,
    iva: service.iva,
    unidad: service.unidad,
    activo: service.activo,
    precioReferenciaUsd,
    priceUpdatedAt: freshness.priceUpdatedAt,
    priceAgeDays: freshness.priceAgeDays,
    isPriceStale: freshness.isPriceStale,
    updatedAt: service.updatedAt,
  };

  if (canViewRealCosts(role)) {
    return {
      ...base,
      costoBaseUsd: service.costoBaseUsd,
    };
  }

  return base;
}

/**
 * Devuelve los nombres únicos no vacíos de optionGroup en orden de aparición.
 */
export function getQuoteOptionGroups(items = []) {
  const seen = new Set();
  const groups = [];
  for (const item of items || []) {
    const g = (item?.optionGroup || '').trim();
    if (g && !seen.has(g)) {
      seen.add(g);
      groups.push(g);
    }
  }
  return groups;
}

/**
 * Devuelve los ítems efectivos del presupuesto según selectedOptionGroup y combineOptionTotals.
 * Si no hay opción seleccionada o se combinan totales, devuelve todos los ítems.
 * Si la opción seleccionada no coincide con ningún ítem, hace fallback a todos los ítems.
 */
export function getEffectiveQuoteItems(quote) {
  const items = quote?.items || [];
  const selected = (quote?.selectedOptionGroup || '').trim();
  if (!selected || quote?.combineOptionTotals) {
    return items;
  }
  const filtered = items.filter((item) => (item?.optionGroup || '').trim() === selected);
  return filtered.length > 0 ? filtered : items;
}

/**
 * Calcula la base comisionable de un presupuesto:
 * Suma por ítem del valor de referencia (precioReferenciaUsd * cantidad),
 * antes de aplicar el markup único de Iotek (sellerMarkupPct) e IVA.
 * Respeta selectedOptionGroup cuando existe y combineOptionTotals es false.
 */
export function calcQuoteCommissionBase(quote) {
  if (!quote) {
    return {
      currency: 'USD',
      totalCost: 0,
      totalBeforeIotekMarkup: 0,
      extraBaseAmount: 0,
      selectedOptionGroup: null,
      availableOptionGroups: [],
      combineOptionTotals: false,
    };
  }

  const currency = quote.currency === 'ARS' ? 'ARS' : 'USD';
  const rate = currency === 'ARS' ? Number(quote.exchangeRate) || 1 : 1;
  const effectiveItems = getEffectiveQuoteItems(quote);

  let totalCostUsd = 0;
  let totalBeforeIotekUsd = 0;

  for (const item of effectiveItems) {
    const qty = Math.max(parseInt(item.cantidad, 10) || 1, 1);
    const costUsd = Number(item.costoBaseUsd) || 0;
    const refUsd = Number(item.precioReferenciaUsd) || 0;

    totalCostUsd += costUsd * qty;
    totalBeforeIotekUsd += refUsd * qty;
  }

  const totalBeforeIotekMarkup = round2(totalBeforeIotekUsd * rate);

  return {
    currency,
    totalCost: round2(totalCostUsd * rate),
    totalBeforeIotekMarkup,
    extraBaseAmount: totalBeforeIotekMarkup,
    selectedOptionGroup: (quote.selectedOptionGroup || '').trim() || null,
    availableOptionGroups: getQuoteOptionGroups(quote.items || []),
    combineOptionTotals: Boolean(quote.combineOptionTotals),
  };
}

export function calcCommissionAmount(baseAmount, commissionPct) {
  const base = Math.max(0, Number(baseAmount) || 0);
  const pct = Math.max(0, Number(commissionPct) || 0);
  return round2((base * pct) / 100);
}
