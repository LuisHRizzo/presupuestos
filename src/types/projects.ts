import type {
  CommissionStatus,
  Currency,
  MaterialStatus,
  OpportunityStage,
  ProjectStatus,
  QuoteStatus,
  Role,
  SaleMode,
  TaskPriority,
  TaskStatus,
} from './common';
import type { PreventaAssessment } from './crm';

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
  dolibarrId?: number | null;
  dolibarrSyncedAt?: string | null;
  startDate: string | null;
  targetEndDate: string | null;
  actualEndDate: string | null;
  metrics: ProjectMetrics;
  commissions?: Array<{
    id: number;
    userId: number | null;
    personName?: string | null;
    roleLabel?: string | null;
    commissionPct: number;
    baseAmount: number;
    commissionAmount: number;
    paidAmount: number;
    currency: Currency;
    status: CommissionStatus;
    user: { id: number; nombre: string } | null;
  }>;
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

export type DeliveryNoteStatus = 'EMITIDO' | 'FIRMADO' | 'ANULADO';

export interface DeliveryNoteItem {
  id: number;
  deliveryNoteId: number;
  projectMaterialId: number | null;
  codigo: string | null;
  descripcion: string;
  unidad: string | null;
  quantityOrdered: number;
  quantityDelivered: number;
  quantityPendingAfter: number;
  serialNumbers: string | null;
}

export interface DeliveryNote {
  id: number;
  numero: string;
  projectId: number;
  status: DeliveryNoteStatus;
  deliveryDate: string;
  deliveryAddress: string | null;
  recipientName: string | null;
  recipientDni: string | null;
  deliveredBy: string | null;
  notes: string | null;
  signedAttachmentName: string | null;
  signedAttachmentMime: string | null;
  signedAt: string | null;
  dolibarrDocSyncedAt?: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdById: number;
  createdBy?: { id: number; nombre: string; email?: string };
  items: DeliveryNoteItem[];
  createdAt: string;
}

export interface DeliveryNoteDetail extends DeliveryNote {
  project: {
    id: number;
    code: string;
    name: string;
    client: {
      id: number;
      nombre: string;
      cuit: string | null;
      direccion: string | null;
      telefono: string | null;
      email: string | null;
    };
  };
  company: {
    companyName: string;
    companyCuit: string;
    companyAddress: string;
    companyTagline: string;
  };
}

export interface ProjectDeliveryNotesResponse {
  items: DeliveryNote[];
  deliveredByMaterialId: Record<number, number>;
}
