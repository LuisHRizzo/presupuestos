import type {
  Currency,
  OpportunityStage,
  QuoteDocumentType,
  QuoteItemType,
  QuoteStatus,
  Role,
  SaleMode,
} from './common';
import type { Client } from './crm';

export interface ProposalData {
  tituloCarta: string;
  lugarFecha: string;
  introduccion: string;
  condicion1Definiciones: string;
  condicion2Objeto: string;
  condicion3Opcionales: string;
  condicion4Declaraciones: string;
  condicion5RequisitosCliente: string;
  condicion6PlazosModalidad: string;
  condicion7NotaEconomica: string;
  condicion8FacturacionPago: string;
  firmaCaracter: string;
}

export interface QuoteSummary {
  id: number;
  numero: string;
  version: number;
  status: QuoteStatus;
  documentType?: QuoteDocumentType;
  modalidad: SaleMode;
  currency: Currency;
  total: number;
  projectName: string | null;
  dolibarrId?: number | null;
  dolibarrSyncedAt?: string | null;
  createdAt: string;
}

export interface QuoteItem {
  id?: number;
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
  precioUnitario: number;
  descuentoPct: number;
  ivaPct: number;
  ivaAmount: number;
  cantidad: number;
  subtotal: number;
  totalLinea: number;
}

export interface Quote {
  id: number;
  numero: string;
  version: number;
  parentQuoteId: number | null;
  status: QuoteStatus;
  documentType?: QuoteDocumentType;
  modalidad: SaleMode;
  currency: Currency;
  exchangeRate: number;
  referenceMarkupPct?: number; // Solo ADMIN / PM
  sellerMarkupPct: number;
  dolibarrId?: number | null;
  dolibarrSyncedAt?: string | null;
  projectName: string | null;
  projectDescription: string | null;
  objectives?: string | null;
  scope: string | null;
  outOfScope: string | null;
  solution: string | null;
  paymentTerms?: string | null;
  deliveryTime?: string | null;
  warrantyTerms?: string | null;
  combineOptionTotals?: boolean;
  selectedOptionGroup?: string | null;
  proposalData: ProposalData | null;
  offerLetter?: string | null;
  notes: string | null;
  validUntil: string | null;
  subtotal: number;
  totalIva: number;
  total: number;
  shareToken: string;
  managerApproved?: boolean;
  managerApprovedAt?: string | null;
  managerApprovedById?: number | null;
  managerApprovedBy?: { id: number; nombre: string } | null;
  managerApprovalNotes?: string | null;
  clientId: number | null;
  client: Client | null;
  opportunityId?: number | null;
  opportunity?: { id: number; title: string; stage: OpportunityStage } | null;
  userId: number;
  user: { id: number; nombre: string; email: string; role: Role };
  items: QuoteItem[];
  _count?: { items: number };
  internalMetrics?: {
    totalCostoUsd: number;
    totalReferenciaUsd: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PublicQuote {
  numero: string;
  version: number;
  status: QuoteStatus;
  documentType?: QuoteDocumentType;
  modalidad: SaleMode;
  currency: Currency;
  exchangeRate: number;
  projectName: string | null;
  projectDescription: string | null;
  objectives?: string | null;
  scope: string | null;
  outOfScope: string | null;
  solution: string | null;
  paymentTerms?: string | null;
  deliveryTime?: string | null;
  warrantyTerms?: string | null;
  combineOptionTotals?: boolean;
  selectedOptionGroup?: string | null;
  proposalData: ProposalData | null;
  offerLetter?: string | null;
  notes: string | null;
  validUntil: string | null;
  subtotal: number;
  totalIva: number;
  total: number;
  createdAt: string;
  client: {
    nombre: string;
    cuit: string | null;
    direccion: string | null;
    telefono: string | null;
    email: string | null;
  } | null;
  agente: {
    nombre: string;
    email: string;
  } | null;
  company: {
    companyName: string;
    companyTagline: string;
    companyCuit?: string;
    companyAddress?: string;
  };
  items: Omit<QuoteItem, 'costoBaseUsd' | 'precioReferenciaUsd'>[];
}

export interface ImportSheetPreview {
  sheetName: string;
  headerRowIndex: number;
  headers: string[];
  rowCount: number;
  sampleRows: unknown[][];
  suggestedMapping: Record<string, number | null>;
}

export interface ImportPreviewResponse {
  filename: string;
  detectedProvider: string;
  sheets: ImportSheetPreview[];
}

export interface ImportBatch {
  id: number;
  filename: string;
  proveedor: string | null;
  status: string;
  totalRows: number;
  updatedCount: number;
  errorCount: number;
  errorsJson: string | null;
  createdAt: string;
  user: { id: number; nombre: string; email: string } | null;
}
