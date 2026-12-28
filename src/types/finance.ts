import type {
  Currency,
  ExpenseCategory,
  InvoiceDirection,
  InvoiceStatus,
  InvoiceType,
  ProjectStatus,
  SubscriptionAdjustment,
  SubscriptionFrequency,
  SubscriptionPeriodStatus,
} from './common';

export interface InvoiceVatLine {
  ratePct: number;
  netAmount: number;
  ivaAmount?: number;
}

export interface ProjectInvoice {
  id: number;
  projectId: number | null;
  assignedUserId?: number | null;
  assignedUser?: { id: number; nombre: string } | null;
  direction: InvoiceDirection;
  invoiceType: InvoiceType;
  number: string;
  issueDate: string;
  dueDate: string | null;
  status: InvoiceStatus;
  paidAt: string | null;
  paymentNotes: string | null;
  dolibarrId?: number | null;
  dolibarrSyncedAt?: string | null;
  attachmentName?: string | null;
  attachmentMime?: string | null;
  attachmentSize?: number | null;
  dolibarrDocSyncedAt?: string | null;
  supplierId: number | null;
  supplier?: { id: number; nombre: string } | null;
  counterpartyName: string | null;
  currency: Currency;
  exchangeRate: number;
  netAmount: number;
  ivaRatePct: number;
  ivaAmount: number;
  ivaBreakdown?: InvoiceVatLine[] | null;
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
  projectId: number | null;
  assignedUserId?: number | null;
  assignedUser?: { id: number; nombre: string } | null;
  category: ExpenseCategory;
  description: string;
  date: string;
  currency: Currency;
  exchangeRate: number;
  amount: number;
  notes: string | null;
  supplierId?: number | null;
  supplier?: { id: number; nombre: string } | null;
  attachmentName?: string | null;
  attachmentMime?: string | null;
  attachmentSize?: number | null;
  dolibarrDocSyncedAt?: string | null;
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
  iibbBalance?: number;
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
    exchangeRate?: number | null;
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
  globalUsdRate?: number;
}

export interface FinanceOverviewResponse {
  defaultUsdRate: number;
  totalsArs: {
    currency: Currency;
    invoicedNet: number;
    purchasesNet: number;
    informalExpenses: number;
    ivaBalance: number;
    iibbBalance?: number;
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
    iibbBalance?: number;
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
    project: { id: number; code: string; name: string } | null;
  })[];
  generalInvoices?: ProjectInvoice[];
  generalExpenses?: ProjectExpense[];
  dueSubscriptionPeriods: (SubscriptionPeriod & {
    subscription: ProjectSubscription & {
      project: { id: number; code: string; name: string; client: { nombre: string } };
    };
  })[];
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
    project: { id: number; code: string; name: string } | null;
  }[];
}
