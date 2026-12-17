import type {
  ActivityType,
  Currency,
  ExpenseCategory,
  InvoiceStatus,
  InvoiceType,
  MaterialStatus,
  OpportunityStage,
  ProjectStatus,
  QuoteStatus,
  Role,
  SaleMode,
  SubscriptionFrequency,
  SubscriptionPeriodStatus,
  TaskPriority,
  TaskStatus,
} from '../types';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatMoney(amount: number | undefined | null, currency: Currency = 'USD'): string {
  const val = Number(amount) || 0;
  const formatted = val.toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency === 'ARS' ? `$ ${formatted}` : `USD ${formatted}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export const QUOTE_STATUS_META: Record<QuoteStatus, { label: string; badgeClass: string }> = {
  DRAFT:    { label: 'Borrador',  badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  SENT:     { label: 'Enviado',   badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  APPROVED: { label: 'Aprobado',  badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REJECTED: { label: 'Rechazado', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  EXPIRED:  { label: 'Vencido',   badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
};

export const SALE_MODE_META: Record<SaleMode, { label: string; badgeClass: string }> = {
  IOTEC:        { label: 'Metodología IOTEC', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  VENTA_RAPIDA: { label: 'Venta Rápida',      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
};

export const ROLE_META: Record<Role, { label: string; badgeClass: string }> = {
  ADMIN:      { label: 'Administrador', badgeClass: 'bg-purple-50 text-purple-700 border-purple-200' },
  PM:         { label: 'Project Manager', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  INSTALADOR: { label: 'Instalador',    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export const OPPORTUNITY_STAGES: OpportunityStage[] = [
  'LEAD',
  'RELEVAMIENTO',
  'COTIZACION',
  'NEGOCIACION',
  'GANADA',
  'PERDIDA',
];

export const OPPORTUNITY_STAGE_META: Record<
  OpportunityStage,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    columnBorderClass: string;
    defaultProbability: number;
  }
> = {
  LEAD: {
    label: 'Nuevo Lead',
    shortLabel: 'Lead',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    columnBorderClass: 'border-t-slate-400',
    defaultProbability: 10,
  },
  RELEVAMIENTO: {
    label: 'Relevamiento / Visita',
    shortLabel: 'Relevamiento',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    columnBorderClass: 'border-t-indigo-500',
    defaultProbability: 25,
  },
  COTIZACION: {
    label: 'Cotización Enviada',
    shortLabel: 'Cotización',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    columnBorderClass: 'border-t-sky-500',
    defaultProbability: 50,
  },
  NEGOCIACION: {
    label: 'Negociación',
    shortLabel: 'Negociación',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    columnBorderClass: 'border-t-amber-500',
    defaultProbability: 75,
  },
  GANADA: {
    label: 'Ganada',
    shortLabel: 'Ganada',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    columnBorderClass: 'border-t-emerald-500',
    defaultProbability: 100,
  },
  PERDIDA: {
    label: 'Perdida',
    shortLabel: 'Perdida',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    columnBorderClass: 'border-t-rose-500',
    defaultProbability: 0,
  },
};

export const ACTIVITY_TYPE_META: Record<ActivityType, { label: string; badgeClass: string }> = {
  LLAMADA:        { label: 'Llamada',        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  WHATSAPP:       { label: 'WhatsApp',       badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  VISITA_TECNICA: { label: 'Visita Técnica', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  REUNION:        { label: 'Reunión',        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200' },
  EMAIL:          { label: 'Email',          badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  NOTA:           { label: 'Nota',           badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export const PROJECT_STATUS_META: Record<ProjectStatus, { label: string; badgeClass: string }> = {
  PLANIFICACION:    { label: 'Planificación',    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  COMPRAS_ACOPIO:   { label: 'Compras / Acopio', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  EN_OBRA:          { label: 'En Obra',          badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  PUESTA_EN_MARCHA: { label: 'Puesta en Marcha', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  ENTREGADO:        { label: 'Entregado',        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  EN_GARANTIA:      { label: 'En Garantía',      badgeClass: 'bg-teal-50 text-teal-700 border-teal-200' },
  PAUSADO:          { label: 'Pausado',          badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const TASK_STATUS_META: Record<TaskStatus, { label: string; badgeClass: string }> = {
  PENDIENTE:   { label: 'Pendiente',   badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  EN_PROGRESO: { label: 'En Progreso', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  BLOQUEADA:   { label: 'Bloqueada',   badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  COMPLETADA:  { label: 'Completada',  badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export const TASK_PRIORITY_META: Record<TaskPriority, { label: string; badgeClass: string }> = {
  BAJA:    { label: 'Baja',    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
  MEDIA:   { label: 'Media',   badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  ALTA:    { label: 'Alta',    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  URGENTE: { label: 'Urgente', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const MATERIAL_STATUS_META: Record<MaterialStatus, { label: string; badgeClass: string }> = {
  PENDIENTE:   { label: 'Pendiente',   badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  PEDIDO:      { label: 'Pedido',      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  EN_DEPOSITO: { label: 'En Depósito', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  EN_OBRA:     { label: 'En Obra',     badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  ENTREGADO:   { label: 'Entregado',   badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export const INVOICE_TYPE_META: Record<InvoiceType, { label: string }> = {
  FACTURA_A:    { label: 'Factura A' },
  FACTURA_B:    { label: 'Factura B' },
  FACTURA_C:    { label: 'Factura C' },
  NOTA_CREDITO: { label: 'Nota de Crédito' },
  NOTA_DEBITO:  { label: 'Nota de Débito' },
};

export const INVOICE_STATUS_META: Record<InvoiceStatus, { label: string; badgeClass: string }> = {
  PENDIENTE: { label: 'Pendiente', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  PARCIAL:   { label: 'Parcial',   badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  PAGADA:    { label: 'Pagada / Cobrada', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  VENCIDA:   { label: 'Vencida',   badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  ANULADA:   { label: 'Anulada',   badgeClass: 'bg-slate-100 text-slate-500 border-slate-200' },
};

export const EXPENSE_CATEGORY_META: Record<ExpenseCategory, { label: string }> = {
  VIATICOS:           { label: 'Viáticos' },
  FLETE:              { label: 'Flete / Traslados' },
  MANO_OBRA:          { label: 'Mano de obra eventual' },
  MATERIALES_MENORES: { label: 'Materiales menores' },
  PEAJES:             { label: 'Peajes / Estacionamiento' },
  OTRO:               { label: 'Otro gasto' },
};

export const SUBSCRIPTION_FREQUENCY_META: Record<SubscriptionFrequency, { label: string }> = {
  MENSUAL:    { label: 'Mensual' },
  TRIMESTRAL: { label: 'Trimestral' },
  SEMESTRAL:  { label: 'Semestral' },
  ANUAL:      { label: 'Anual' },
};

export const SUBSCRIPTION_PERIOD_STATUS_META: Record<
  SubscriptionPeriodStatus,
  { label: string; badgeClass: string }
> = {
  PENDIENTE: { label: 'Pendiente', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  FACTURADO: { label: 'Facturado', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  COBRADO:   { label: 'Cobrado',   badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};
