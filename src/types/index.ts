export type Role = 'ADMIN' | 'PM' | 'INSTALADOR';
export type QuoteStatus = 'DRAFT' | 'SENT' | 'APPROVED' | 'REJECTED' | 'EXPIRED';
export type SaleMode = 'IOTEC' | 'VENTA_RAPIDA';
export type Currency = 'USD' | 'ARS';
export type QuoteItemType = 'PRODUCT' | 'SERVICE' | 'EXTRA';
export type OpportunityStage =
  | 'LEAD'
  | 'RELEVAMIENTO'
  | 'COTIZACION'
  | 'NEGOCIACION'
  | 'GANADA'
  | 'PERDIDA';
export type ActivityType =
  | 'LLAMADA'
  | 'WHATSAPP'
  | 'VISITA_TECNICA'
  | 'REUNION'
  | 'EMAIL'
  | 'NOTA';
export type ProjectStatus =
  | 'PLANIFICACION'
  | 'COMPRAS_ACOPIO'
  | 'EN_OBRA'
  | 'PUESTA_EN_MARCHA'
  | 'ENTREGADO'
  | 'EN_GARANTIA'
  | 'PAUSADO';
export type TaskStatus = 'PENDIENTE' | 'EN_PROGRESO' | 'BLOQUEADA' | 'COMPLETADA';
export type TaskPriority = 'BAJA' | 'MEDIA' | 'ALTA' | 'URGENTE';
export type MaterialStatus = 'PENDIENTE' | 'PEDIDO' | 'EN_DEPOSITO' | 'EN_OBRA' | 'ENTREGADO';
export type InvoiceDirection = 'EMITIDA' | 'RECIBIDA';
export type InvoiceType =
  | 'FACTURA_A'
  | 'FACTURA_B'
  | 'FACTURA_C'
  | 'NOTA_CREDITO'
  | 'NOTA_DEBITO';
export type InvoiceStatus = 'PENDIENTE' | 'PARCIAL' | 'PAGADA' | 'VENCIDA' | 'ANULADA';
export type ExpenseCategory =
  | 'VIATICOS'
  | 'FLETE'
  | 'MANO_OBRA'
  | 'MATERIALES_MENORES'
  | 'PEAJES'
  | 'OTRO';
export type SubscriptionFrequency = 'MENSUAL' | 'TRIMESTRAL' | 'SEMESTRAL' | 'ANUAL';
export type SubscriptionAdjustment = 'NONE' | 'USD_TC' | 'IPC_PCT';
export type SubscriptionPeriodStatus = 'PENDIENTE' | 'FACTURADO' | 'COBRADO';

export interface User {
  id: number;
  nombre: string;
  email: string;
  role: Role;
  defaultMarkupPct: number;
  activo: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SystemConfig {
  id: number;
  referenceMarkupPct?: number; // Solo visible para ADMIN y PM
  defaultUsdRate: number;
  companyName: string;
  companyTagline: string;
  companyCuit?: string;
  companyAddress?: string;
  quoteValidityDays: number;
  priceStaleDays: number;
  offerLetterSystemPrompt?: string | null;
  defaultOfferLetterPrompt?: string;
  aiAvailable?: boolean;
  updatedAt?: string;
}

export interface Supplier {
  id: number;
  nombre: string;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
  notas: string | null;
  activo: boolean;
  createdAt?: string;
  updatedAt?: string;
}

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

export interface Product {
  id: number;
  codigo: string;
  descripcion: string;
  marca: string | null;
  categoria: string | null;
  proveedor: string | null;
  iva: number;
  stockTotal: number;
  activo: boolean;
  precioReferenciaUsd: number;
  priceUpdatedAt?: string | null;
  priceAgeDays?: number;
  isPriceStale?: boolean;
  costoBaseUsd?: number; // Solo ADMIN / PM
  precioGremio?: number | null;
  precioPmp?: number | null;
  updatedAt?: string;
}

export interface ServiceItem {
  id: number;
  codigo: string;
  descripcion: string;
  tipo: string;
  iva: number;
  unidad: string;
  activo: boolean;
  precioReferenciaUsd: number;
  priceUpdatedAt?: string | null;
  priceAgeDays?: number;
  isPriceStale?: boolean;
  costoBaseUsd?: number; // Solo ADMIN / PM
  updatedAt?: string;
}

export interface KitItem {
  id: number;
  kitId: number;
  productId: number | null;
  serviceId: number | null;
  cantidad: number;
  product: Product | null;
  service: ServiceItem | null;
}

export interface Kit {
  id: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  items: KitItem[];
  totalReferenciaUsd: number;
  totalCostoUsd?: number; // Solo ADMIN / PM
}

export interface Contact {
  id: number;
  clientId: number;
  nombre: string;
  cargo: string | null;
  telefono: string | null;
  email: string | null;
  esPrincipal: boolean;
  notas: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ClientOpportunitySummary {
  id: number;
  title: string;
  stage: OpportunityStage;
  estimatedAmount: number;
  currency: Currency;
  updatedAt: string;
}

export interface Client {
  id: number;
  nombre: string;
  cuit: string | null;
  direccion: string | null;
  telefono: string | null;
  email: string | null;
  notas: string | null;
  ownerId: number;
  owner?: { id: number; nombre: string; email: string };
  contacts?: Contact[];
  opportunities?: ClientOpportunitySummary[];
  _count?: { quotes: number; opportunities?: number; contacts?: number };
  quotes?: QuoteSummary[];
  createdAt?: string;
}

export interface Activity {
  id: number;
  type: ActivityType;
  summary: string;
  dueAt: string | null;
  completed: boolean;
  completedAt: string | null;
  opportunityId: number | null;
  clientId: number | null;
  userId: number;
  user?: { id: number; nombre: string };
  createdAt: string;
  updatedAt?: string;
}

export interface OpportunityQuoteSummary {
  id: number;
  numero: string;
  version: number;
  status: QuoteStatus;
  modalidad?: SaleMode;
  currency: Currency;
  total: number;
  validUntil: string | null;
  projectName?: string | null;
  createdAt: string;
}

export interface Opportunity {
  id: number;
  title: string;
  clientId: number;
  client: {
    id: number;
    nombre: string;
    telefono: string | null;
    email: string | null;
    contacts?: Contact[];
  };
  contactId: number | null;
  contact: Contact | null;
  ownerId: number;
  owner: { id: number; nombre: string; email: string; role?: Role };
  stage: OpportunityStage;
  probability: number;
  estimatedAmount: number;
  currency: Currency;
  source: string | null;
  expectedCloseDate: string | null;
  nextFollowUpAt: string | null;
  notes: string | null;
  lostReason: string | null;
  wonAt: string | null;
  hasPurchaseOrder: boolean;
  purchaseOrderNumber: string | null;
  purchaseOrderDate: string | null;
  quotes?: OpportunityQuoteSummary[];
  projects?: { id: number; code: string; name: string; status: ProjectStatus }[];
  preventa?: PreventaAssessment | null;
  activities?: Activity[];
  _count?: { quotes: number; activities: number };
  createdAt: string;
  updatedAt: string;
}

export interface OpportunityMetrics {
  openCount: number;
  wonCount: number;
  lostCount: number;
  conversionRatePct: number;
  openTotalUsd: number;
  openTotalArs: number;
  weightedUsd: number;
  weightedArs: number;
  overdueFollowUps: number;
  expiringQuotes: number;
}

export interface OpportunityListResponse {
  items: Opportunity[];
  metrics: OpportunityMetrics;
}

export interface ProjectMetrics {
  tasksTotal: number;
  tasksCompleted: number;
  progressPct: number;
  loggedHours: number;
  materialsTotal: number;
  materialsReady: number;
}

export interface ProjectPhase {
  id: number;
  projectId: number;
  name: string;
  order: number;
  isMilestone: boolean;
  startDate: string | null;
  endDate: string | null;
  createdAt?: string;
}

export interface TaskTimeLog {
  id: number;
  taskId: number;
  userId: number;
  user?: { id: number; nombre: string };
  hours: number;
  date: string;
  notes: string | null;
  createdAt: string;
}

export interface ProjectTask {
  id: number;
  projectId: number;
  phaseId: number | null;
  phase?: { id: number; name: string } | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: number | null;
  assignee?: { id: number; nombre: string; role?: Role } | null;
  dependsOnTaskId: number | null;
  startDate: string | null;
  dueDate: string | null;
  progressPct: number;
  estimatedHours: number;
  loggedHours: number;
  order: number;
  timeLogs?: TaskTimeLog[];
  createdAt?: string;
}

export interface ProjectMaterial {
  id: number;
  projectId: number;
  productId: number | null;
  codigo: string | null;
  descripcion: string;
  cantidad: number;
  unidad: string | null;
  supplierId: number | null;
  supplier?: { id: number; nombre: string } | null;
  status: MaterialStatus;
  expectedAt: string | null;
  notes: string | null;
}

export interface ProjectSummary {
  id: number;
  code: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  clientId: number;
  client: { id: number; nombre: string };
  opportunityId: number | null;
  opportunity?: { id: number; title: string } | null;
  quoteId: number | null;
  quote?: { id: number; numero: string; version: number } | null;
  pmId: number;
  pm: { id: number; nombre: string; email: string };
  currency: Currency;
  saleMode?: SaleMode;
  budgetAmount: number;
  estimatedHours: number;
  iibbRatePct: number;
  gananciasRatePct?: number;
  activationCompleted?: boolean;
  activationDocsVerified?: boolean;
  activationCommercialVerified?: boolean;
  activationHandoffVerified?: boolean;
  isLocked?: boolean;
  lockReason?: string | null;
  startDate: string | null;
  targetEndDate: string | null;
  actualEndDate: string | null;
  metrics: ProjectMetrics;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail extends Omit<ProjectSummary, 'client' | 'opportunity' | 'quote'> {
  client: {
    id: number;
    nombre: string;
    telefono: string | null;
    email: string | null;
    direccion: string | null;
  };
  opportunity?: {
    id: number;
    title: string;
    stage: OpportunityStage;
    purchaseOrderNumber: string | null;
    hasPurchaseOrder?: boolean;
    preventa?: PreventaAssessment | null;
  } | null;
  quote?: {
    id: number;
    numero: string;
    version: number;
    status: QuoteStatus;
    total: number;
    currency: Currency;
  } | null;
  scope: string | null;
  outOfScope: string | null;
  phases: ProjectPhase[];
  tasks: ProjectTask[];
  materials: ProjectMaterial[];
}

export interface MyTaskItem extends ProjectTask {
  project: {
    id: number;
    code: string;
    name: string;
    status: ProjectStatus;
    client: { id: number; nombre: string };
  };
  _count?: { timeLogs: number };
}

export interface ProjectInvoice {
  id: number;
  projectId: number;
  direction: InvoiceDirection;
  invoiceType: InvoiceType;
  number: string;
  issueDate: string;
  dueDate: string | null;
  status: InvoiceStatus;
  paidAt: string | null;
  paymentNotes: string | null;
  supplierId: number | null;
  supplier?: { id: number; nombre: string } | null;
  counterpartyName: string | null;
  currency: Currency;
  exchangeRate: number;
  netAmount: number;
  ivaRatePct: number;
  ivaAmount: number;
  retencionesIva: number;
  percepcionesIva: number;
  retencionesIibb: number;
  percepcionesIibb: number;
  retencionesGanancias: number;
  totalAmount: number;
  notes: string | null;
  subscriptionPeriodId: number | null;
  userId: number;
  user?: { id: number; nombre: string };
  createdAt: string;
}

export interface ProjectExpense {
  id: number;
  projectId: number;
  category: ExpenseCategory;
  description: string;
  date: string;
  currency: Currency;
  exchangeRate: number;
  amount: number;
  notes: string | null;
  userId: number;
  user?: { id: number; nombre: string };
  createdAt: string;
}

export interface SubscriptionPeriod {
  id: number;
  subscriptionId: number;
  periodNumber: number;
  periodLabel: string;
  dueDate: string;
  netAmount: number;
  adjustmentPct: number;
  status: SubscriptionPeriodStatus;
  invoices?: {
    id: number;
    number: string;
    status: InvoiceStatus;
    totalAmount: number;
    currency: Currency;
  }[];
}

export interface ProjectSubscription {
  id: number;
  projectId: number;
  name: string;
  frequency: SubscriptionFrequency;
  currency: Currency;
  baseAmount: number;
  ivaRatePct: number;
  adjustmentType: SubscriptionAdjustment;
  startDate: string;
  totalPeriods: number;
  active: boolean;
  notes: string | null;
  periods: SubscriptionPeriod[];
}

export interface FinancialSummary {
  currency: Currency;
  budgetAmount: number;
  invoicedNet: number;
  invoicedTotal: number;
  collectedTotal: number;
  accruedSubscriptionsNet: number;
  purchasesNet: number;
  purchasesTotal: number;
  paidToSuppliersTotal: number;
  informalExpenses: number;
  ivaDebito: number;
  ivaCredito: number;
  ivaRetPer: number;
  ivaBalance: number;
  iibbRatePct: number;
  iibbEstimated: number;
  iibbRetPer: number;
  iibbNetPayable: number;
  gananciasRatePct: number;
  fiscalProfit: number;
  gananciasEstimated: number;
  gananciasRet: number;
  gananciasNetPayable: number;
  fiscalNetResult: number;
  realNetResult: number;
  realMarginPct: number;
}

export interface ProjectFinanceResponse {
  project: {
    id: number;
    code: string;
    name: string;
    currency: Currency;
    budgetAmount: number;
    iibbRatePct: number;
    gananciasRatePct: number;
    client: { id: number; nombre: string };
  };
  invoices: ProjectInvoice[];
  expenses: ProjectExpense[];
  subscriptions: ProjectSubscription[];
  summaryArs: FinancialSummary;
  summaryUsd: FinancialSummary;
  defaultUsdRate: number;
}

export interface FinanceOverviewResponse {
  defaultUsdRate: number;
  totalsArs: {
    currency: Currency;
    invoicedNet: number;
    purchasesNet: number;
    informalExpenses: number;
    ivaBalance: number;
    iibbNetPayable: number;
    gananciasNetPayable: number;
    realNetResult: number;
  };
  totalsUsd: {
    currency: Currency;
    invoicedNet: number;
    purchasesNet: number;
    informalExpenses: number;
    ivaBalance: number;
    iibbNetPayable: number;
    gananciasNetPayable: number;
    realNetResult: number;
  };
  projects: {
    id: number;
    code: string;
    name: string;
    status: ProjectStatus;
    client: { id: number; nombre: string };
    summaryArs: FinancialSummary;
    summaryUsd: FinancialSummary;
  }[];
  pendingClientInvoices: (ProjectInvoice & {
    project: { id: number; code: string; name: string; client: { nombre: string } };
  })[];
  pendingSupplierInvoices: (ProjectInvoice & {
    project: { id: number; code: string; name: string };
  })[];
  dueSubscriptionPeriods: (SubscriptionPeriod & {
    subscription: ProjectSubscription & {
      project: { id: number; code: string; name: string; client: { nombre: string } };
    };
  })[];
}

export type GanttTemplateKey = 'CCTV_ESTANDAR' | 'CONTROL_ACCESOS' | 'DOMOTICA';

export interface ResourceLoadTask extends ProjectTask {
  project: {
    id: number;
    code: string;
    name: string;
    client: { nombre: string };
  };
}

export interface ResourceLoadUser {
  id: number;
  nombre: string;
  role: Role;
  assignedTasks: ResourceLoadTask[];
}

export interface ResourceLoadResponse {
  from: string;
  to: string;
  users: ResourceLoadUser[];
}

export interface AuditLogItem {
  id: number;
  userId: number | null;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: number | null;
  entityLabel: string | null;
  projectId: number | null;
  opportunityId: number | null;
  summary: string;
  changes: Record<string, { before: unknown; after: unknown }> | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface AuditLogResponse {
  items: AuditLogItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface PreventaAssessment {
  id: number;
  opportunityId: number;
  status: 'DRAFT' | 'COMPLETED';
  customerNeed: string | null;
  siteScope: string | null;
  existingInfrastructure: string | null;
  connectivityPower: string | null;
  risks: string | null;
  fieldVisitRequired: boolean;
  visitDate: string | null;
  evidenceSummary: string | null;
  completedAt: string | null;
  completedById: number | null;
  completedBy?: { id: number; nombre: string } | null;
}

export interface TrashResponse {
  projects: {
    id: number;
    code: string;
    name: string;
    deletedAt: string;
    deletionReason: string | null;
    client: { nombre: string };
  }[];
  invoices: {
    id: number;
    number: string;
    direction: InvoiceDirection;
    currency: Currency;
    totalAmount: number;
    deletedAt: string;
    deletionReason: string | null;
    project: { id: number; code: string; name: string };
  }[];
}

export interface QuoteSummary {
  id: number;
  numero: string;
  version: number;
  status: QuoteStatus;
  modalidad: SaleMode;
  currency: Currency;
  total: number;
  projectName: string | null;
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
  modalidad: SaleMode;
  currency: Currency;
  exchangeRate: number;
  referenceMarkupPct?: number; // Solo ADMIN / PM
  sellerMarkupPct: number;
  projectName: string | null;
  projectDescription: string | null;
  scope: string | null;
  outOfScope: string | null;
  solution: string | null;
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
  modalidad: SaleMode;
  currency: Currency;
  exchangeRate: number;
  projectName: string | null;
  projectDescription: string | null;
  scope: string | null;
  outOfScope: string | null;
  solution: string | null;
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

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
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
