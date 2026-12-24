import { downloadOfferLetterDoc } from '../../lib/docExport';
import type { PastedQuoteLine } from '../ExcelPasteModal';
import type {
  Client,
  Currency,
  Kit,
  Product,
  ProposalData,
  PublicQuote,
  Quote,
  QuoteDocumentType,
  SaleMode,
  ServiceItem,
} from '../../types';
import type { ComputedQuotePreview, DraftLine } from './types';

export function mapQuoteItemsToDraftLines(quote: Quote): DraftLine[] {
  return quote.items.map((it, idx) => ({
    localId: `${it.id ?? idx}-${Date.now()}`,
    itemType: it.itemType,
    productId: it.productId,
    serviceId: it.serviceId,
    codigo: it.codigo,
    descripcion: it.descripcion,
    marca: it.marca,
    unidad: it.unidad,
    optionGroup: it.optionGroup ?? null,
    costoBaseUsd: it.costoBaseUsd,
    referenceMarkupPct: it.referenceMarkupPct ?? null,
    precioReferenciaUsd: it.precioReferenciaUsd,
    ivaPct: it.ivaPct,
    descuentoPct: it.descuentoPct,
    cantidad: it.cantidad,
  }));
}

export function createProductDraftLine(p: Product): DraftLine {
  return {
    localId: `P-${p.id}-${Date.now()}`,
    itemType: 'PRODUCT',
    productId: p.id,
    codigo: p.codigo,
    descripcion: p.descripcion,
    marca: p.marca,
    unidad: 'unidad',
    costoBaseUsd: p.costoBaseUsd,
    precioReferenciaUsd: p.precioReferenciaUsd,
    isPriceStale: p.isPriceStale,
    priceAgeDays: p.priceAgeDays,
    ivaPct: p.iva ?? 21,
    descuentoPct: 0,
    cantidad: 1,
  };
}

export function createServiceDraftLine(s: ServiceItem): DraftLine {
  return {
    localId: `S-${s.id}-${Date.now()}`,
    itemType: 'SERVICE',
    serviceId: s.id,
    codigo: s.codigo,
    descripcion: s.descripcion,
    unidad: s.unidad,
    costoBaseUsd: s.costoBaseUsd,
    precioReferenciaUsd: s.precioReferenciaUsd,
    ivaPct: s.iva ?? 21,
    descuentoPct: 0,
    cantidad: 1,
  };
}

export function createKitDraftLines(kit: Kit): DraftLine[] {
  const newLines: DraftLine[] = [];
  kit.items.forEach((ki, idx) => {
    if (ki.product) {
      newLines.push({
        localId: `KP-${ki.product.id}-${Date.now()}-${idx}`,
        itemType: 'PRODUCT',
        productId: ki.product.id,
        codigo: ki.product.codigo,
        descripcion: ki.product.descripcion,
        marca: ki.product.marca,
        unidad: 'unidad',
        costoBaseUsd: ki.product.costoBaseUsd,
        precioReferenciaUsd: ki.product.precioReferenciaUsd,
        ivaPct: ki.product.iva ?? 21,
        descuentoPct: 0,
        cantidad: ki.cantidad,
      });
    } else if (ki.service) {
      newLines.push({
        localId: `KS-${ki.service.id}-${Date.now()}-${idx}`,
        itemType: 'SERVICE',
        serviceId: ki.service.id,
        codigo: ki.service.codigo,
        descripcion: ki.service.descripcion,
        unidad: ki.service.unidad,
        costoBaseUsd: ki.service.costoBaseUsd,
        precioReferenciaUsd: ki.service.precioReferenciaUsd,
        ivaPct: ki.service.iva ?? 21,
        descuentoPct: 0,
        cantidad: ki.cantidad,
      });
    }
  });
  return newLines;
}

export function createPastedDraftLines(pasted: PastedQuoteLine[]): DraftLine[] {
  return pasted.map((p, idx) => ({
    localId: `PASTE-${Date.now()}-${idx}`,
    itemType: p.itemType,
    productId: p.productId ?? null,
    codigo: p.codigo,
    descripcion: p.descripcion,
    marca: p.marca ?? null,
    unidad: 'unidad',
    costoBaseUsd: p.costoBaseUsd,
    referenceMarkupPct: null,
    precioReferenciaUsd: p.precioReferenciaUsd,
    ivaPct: p.ivaPct,
    descuentoPct: 0,
    cantidad: p.cantidad,
  }));
}

export function buildQuotePayload({
  clientId,
  opportunityId,
  ownerUserId,
  documentType,
  modalidad,
  currency,
  exchangeRate,
  isPrivileged,
  referenceMarkupPct,
  sellerMarkupPct,
  projectName,
  projectDescription,
  objectives,
  scope,
  outOfScope,
  solution,
  paymentTerms,
  deliveryTime,
  warrantyTerms,
  combineOptionTotals,
  selectedOptionGroup,
  validUntil,
  proposalData,
  offerLetter,
  notes,
  lines,
}: {
  clientId: number | '';
  opportunityId: number | null;
  ownerUserId?: number | '';
  documentType: QuoteDocumentType;
  modalidad: SaleMode;
  currency: Currency;
  exchangeRate: number;
  isPrivileged: boolean;
  referenceMarkupPct: number;
  sellerMarkupPct: number;
  projectName: string;
  projectDescription: string;
  objectives: string;
  scope: string;
  outOfScope: string;
  solution: string;
  paymentTerms: string;
  deliveryTime: string;
  warrantyTerms: string;
  combineOptionTotals: boolean;
  selectedOptionGroup?: string | null;
  validUntil: string;
  proposalData: ProposalData | null;
  offerLetter: string;
  notes: string;
  lines: DraftLine[];
}) {
  return {
    clientId: clientId === '' ? null : Number(clientId),
    opportunityId,
    ...(isPrivileged && ownerUserId ? { userId: Number(ownerUserId) } : {}),
    documentType,
    modalidad,
    currency,
    exchangeRate: currency === 'ARS' ? exchangeRate : 1,
    ...(isPrivileged ? { referenceMarkupPct } : {}),
    sellerMarkupPct,
    projectName: projectName.trim() || null,
    projectDescription: projectDescription.trim() || null,
    objectives: objectives.trim() || null,
    scope: scope.trim() || null,
    outOfScope: outOfScope.trim() || null,
    solution: solution.trim() || null,
    paymentTerms: paymentTerms.trim() || null,
    deliveryTime: deliveryTime.trim() || null,
    warrantyTerms: warrantyTerms.trim() || null,
    combineOptionTotals,
    ...(selectedOptionGroup !== undefined ? { selectedOptionGroup } : {}),
    validUntil: validUntil.trim() || null,
    proposalData,
    offerLetter: offerLetter.trim() || null,
    notes: notes.trim() || null,
    items: lines.map((l) => ({
      itemType: l.itemType,
      productId: l.productId ?? null,
      serviceId: l.serviceId ?? null,
      codigo: l.codigo,
      descripcion: l.descripcion,
      marca: l.marca ?? null,
      unidad: l.unidad ?? null,
      optionGroup: l.optionGroup?.trim() || null,
      ...(isPrivileged && l.costoBaseUsd !== undefined ? { costoBaseUsd: l.costoBaseUsd } : {}),
      ...(isPrivileged ? { referenceMarkupPct: l.referenceMarkupPct ?? null } : {}),
      ...(!isPrivileged ? { precioReferenciaUsd: l.precioReferenciaUsd } : {}),
      ivaPct: l.ivaPct,
      descuentoPct: l.descuentoPct,
      cantidad: l.cantidad,
    })),
  };
}

export function buildOfferLetterPayload({
  id,
  numero,
  modalidad,
  currency,
  projectName,
  projectDescription,
  objectives,
  scope,
  outOfScope,
  solution,
  notes,
  combineOptionTotals,
  selectedClient,
  computed,
}: {
  id?: string;
  numero: string;
  modalidad: SaleMode;
  currency: Currency;
  projectName: string;
  projectDescription: string;
  objectives?: string;
  scope: string;
  outOfScope: string;
  solution: string;
  notes: string;
  combineOptionTotals?: boolean;
  selectedClient: Client | null;
  computed: ComputedQuotePreview;
}) {
  return {
    ...(id ? { quoteId: Number(id) } : {}),
    numero: numero || null,
    modalidad,
    currency,
    projectName: projectName.trim() || null,
    projectDescription: projectDescription.trim() || null,
    ...(objectives !== undefined ? { objectives: objectives.trim() || null } : {}),
    scope: scope.trim() || null,
    outOfScope: outOfScope.trim() || null,
    solution: solution.trim() || null,
    notes: notes.trim() || null,
    ...(combineOptionTotals !== undefined ? { combineOptionTotals } : {}),
    client: selectedClient
      ? {
          nombre: selectedClient.nombre,
          cuit: selectedClient.cuit,
          direccion: selectedClient.direccion,
        }
      : null,
    items: computed.detailed.map((l) => ({
      descripcion: l.descripcion,
      cantidad: l.cantidad,
      unidad: l.unidad || 'unidad',
      optionGroup: l.optionGroup?.trim() || null,
      precioUnitario: l.unitPrice,
      ivaPct: l.ivaPct,
      totalLinea: l.lineTotal,
    })),
    subtotal: computed.subtotal,
    totalIva: computed.totalIva,
    total: computed.total,
  };
}

export function exportQuoteOfferDoc({
  numero,
  projectName,
  companyName,
  companyCuit,
  selectedClient,
  currency,
  computed,
  offerLetter,
}: {
  numero: string;
  projectName: string;
  companyName?: string;
  companyCuit?: string;
  selectedClient: Client | null;
  currency: Currency;
  computed: ComputedQuotePreview;
  offerLetter: string;
}) {
  downloadOfferLetterDoc({
    numero: numero || 'borrador',
    projectName: projectName.trim() || undefined,
    companyName,
    companyCuit,
    clientName: selectedClient?.nombre,
    currency,
    items: computed.detailed.map((l) => ({
      codigo: l.codigo,
      descripcion: l.descripcion,
      cantidad: l.cantidad,
      unidad: l.unidad,
      optionGroup: l.optionGroup?.trim() || null,
      precioUnitario: l.unitPrice,
      ivaPct: l.ivaPct,
      totalLinea: l.lineTotal,
    })),
    subtotal: computed.subtotal,
    totalIva: computed.totalIva,
    total: computed.total,
    offerLetter,
  });
}

export function buildBudgetPreviewQuote({
  numero,
  modalidad,
  currency,
  exchangeRate,
  projectName,
  projectDescription,
  objectives,
  solution,
  scope,
  outOfScope,
  paymentTerms,
  deliveryTime,
  warrantyTerms,
  combineOptionTotals,
  notes,
  validUntil,
  selectedClient,
  agente,
  company,
  computed,
}: {
  numero: string;
  modalidad: SaleMode;
  currency: Currency;
  exchangeRate: number;
  projectName: string;
  projectDescription: string;
  objectives: string;
  solution: string;
  scope: string;
  outOfScope: string;
  paymentTerms: string;
  deliveryTime: string;
  warrantyTerms: string;
  combineOptionTotals: boolean;
  notes: string;
  validUntil: string;
  selectedClient: Client | null;
  agente: { nombre: string; email: string } | null;
  company: {
    companyName: string;
    companyTagline: string;
    companyCuit?: string;
    companyAddress?: string;
  };
  computed: ComputedQuotePreview;
}): PublicQuote {
  return {
    numero: numero || 'BORRADOR',
    version: 1,
    status: 'DRAFT',
    documentType: 'PRESUPUESTO',
    modalidad,
    currency,
    exchangeRate,
    projectName: projectName.trim() || null,
    projectDescription: projectDescription.trim() || null,
    objectives: objectives.trim() || null,
    solution: solution.trim() || null,
    scope: scope.trim() || null,
    outOfScope: outOfScope.trim() || null,
    paymentTerms: paymentTerms.trim() || null,
    deliveryTime: deliveryTime.trim() || null,
    warrantyTerms: warrantyTerms.trim() || null,
    combineOptionTotals,
    proposalData: null,
    notes: notes.trim() || null,
    validUntil: validUntil || null,
    subtotal: computed.subtotal,
    totalIva: computed.totalIva,
    total: computed.total,
    createdAt: new Date().toISOString(),
    client: selectedClient
      ? {
          nombre: selectedClient.nombre,
          cuit: selectedClient.cuit,
          direccion: selectedClient.direccion,
          telefono: selectedClient.telefono,
          email: selectedClient.email,
        }
      : null,
    agente,
    company,
    items: computed.detailed.map((l, idx) => ({
      id: idx + 1,
      itemType: l.itemType,
      codigo: l.codigo,
      descripcion: l.descripcion,
      marca: l.marca ?? null,
      unidad: l.unidad ?? null,
      optionGroup: l.optionGroup?.trim() || null,
      precioUnitario: l.unitPrice,
      descuentoPct: l.descuentoPct,
      ivaPct: l.ivaPct,
      ivaAmount: l.lineTotal - l.lineSub,
      cantidad: l.cantidad,
      subtotal: l.lineSub,
      totalLinea: l.lineTotal,
    })),
  };
}
