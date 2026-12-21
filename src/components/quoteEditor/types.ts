import { round2 } from '../../lib/format';
import type { Currency, QuoteItemType } from '../../types';

export interface DraftLine {
  localId: string;
  itemType: QuoteItemType;
  productId?: number | null;
  serviceId?: number | null;
  codigo: string;
  descripcion: string;
  marca?: string | null;
  unidad?: string | null;
  optionGroup?: string | null;
  costoBaseUsd?: number;
  referenceMarkupPct?: number | null;
  precioReferenciaUsd: number;
  isPriceStale?: boolean;
  priceAgeDays?: number;
  ivaPct: number;
  descuentoPct: number;
  cantidad: number;
}

export interface DetailedDraftLine extends DraftLine {
  unitPrice: number;
  lineSub: number;
  lineTotal: number;
}

export interface ComputedQuotePreview {
  detailed: DetailedDraftLine[];
  subtotal: number;
  totalIva: number;
  total: number;
  totalCostoUsd: number;
  totalRefUsd: number;
}

export function computeQuotePreview({
  lines,
  currency,
  exchangeRate,
  sellerMarkupPct,
  referenceMarkupPct,
  isPrivileged,
}: {
  lines: DraftLine[];
  currency: Currency;
  exchangeRate: number;
  sellerMarkupPct: number;
  referenceMarkupPct: number;
  isPrivileged: boolean;
}): ComputedQuotePreview {
  const rate = currency === 'ARS' ? exchangeRate || 1 : 1;
  const sellerFactor = 1 + (sellerMarkupPct || 0) / 100;

  let subtotal = 0;
  let totalIva = 0;
  let total = 0;
  let totalCostoUsd = 0;
  let totalRefUsd = 0;

  const detailed = lines.map((l) => {
    const effectiveRefPct =
      l.referenceMarkupPct !== null && l.referenceMarkupPct !== undefined
        ? l.referenceMarkupPct
        : referenceMarkupPct;

    const effectiveRefUsd =
      isPrivileged && l.costoBaseUsd !== undefined
        ? round2(l.costoBaseUsd * (1 + effectiveRefPct / 100))
        : l.precioReferenciaUsd;

    const discountFactor = 1 - Math.min(Math.max(l.descuentoPct || 0, 0), 100) / 100;
    const unitPrice = round2(effectiveRefUsd * sellerFactor * discountFactor * rate);
    const lineSub = round2(unitPrice * l.cantidad);
    const lineIva = round2(lineSub * ((l.ivaPct || 0) / 100));
    const lineTotal = round2(lineSub + lineIva);

    subtotal = round2(subtotal + lineSub);
    totalIva = round2(totalIva + lineIva);
    total = round2(total + lineTotal);
    totalCostoUsd = round2(totalCostoUsd + (l.costoBaseUsd ?? 0) * l.cantidad);
    totalRefUsd = round2(totalRefUsd + effectiveRefUsd * l.cantidad);

    return { ...l, precioReferenciaUsd: effectiveRefUsd, unitPrice, lineSub, lineTotal };
  });

  return { detailed, subtotal, totalIva, total, totalCostoUsd, totalRefUsd };
}
