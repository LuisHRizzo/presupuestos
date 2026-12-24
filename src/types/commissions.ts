import type { CommissionStatus, Currency, ProjectStatus, Role } from './common';

export interface ProjectCommissionItem {
  id: number;
  projectId: number;
  userId: number | null;
  personName?: string | null;
  roleLabel?: string | null;
  commissionPct: number;
  baseAmount: number;
  commissionAmount: number;
  paidAmount: number;
  currency: Currency;
  exchangeRate?: number | null;
  effectiveExchangeRate?: number;
  commissionAmountArs?: number;
  paidAmountArs?: number;
  pendingAmountArs?: number;
  status: CommissionStatus;
  paidAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  user: {
    id: number;
    nombre: string;
    email: string;
    role: Role;
    commissionPct: number;
  } | null;
  project: {
    id: number;
    code: string;
    name: string;
    status: ProjectStatus;
    currency: Currency;
    budgetAmount: number;
    client: { id: number; nombre: string };
    quote?: { id: number; numero: string; version: number } | null;
  };
}

export interface CommissionCurrencyTotals {
  total: number;
  paid: number;
  pending: number;
}

export interface CommissionUserSummary {
  key?: string;
  userId: number | null;
  nombre: string;
  email: string | null;
  role: string;
  count: number;
  USD: CommissionCurrencyTotals;
  ARS: CommissionCurrencyTotals;
}

export interface CommissionsOverviewResponse {
  items: ProjectCommissionItem[];
  totalsByCurrency: {
    USD: CommissionCurrencyTotals;
    ARS: CommissionCurrencyTotals;
  };
  totalsInArs?: CommissionCurrencyTotals;
  defaultUsdRate?: number;
  summaryByUser: CommissionUserSummary[];
  projectBase?: {
    quoteId?: number | null;
    currency: Currency;
    totalCost: number;
    totalBeforeIotekMarkup: number;
    extraBaseAmount: number;
    exchangeRate?: number;
    selectedOptionGroup?: string | null;
    availableOptionGroups?: string[];
    combineOptionTotals?: boolean;
  } | null;
}
