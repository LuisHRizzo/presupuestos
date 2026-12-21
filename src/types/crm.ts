import type {
  ActivityType,
  Currency,
  OpportunityStage,
  ProjectStatus,
  QuoteStatus,
  Role,
  SaleMode,
} from './common';
import type { QuoteSummary } from './quotes';

export interface Contact {
  id: number;
  clientId: number;
  nombre: string;
  cargo: string | null;
  telefono: string | null;
  email: string | null;
  esPrincipal: boolean;
  notas: string | null;
  dolibarrId?: number | null;
  dolibarrSyncedAt?: string | null;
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
  dolibarrId?: number | null;
  dolibarrSyncedAt?: string | null;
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
