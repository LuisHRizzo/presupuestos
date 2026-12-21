export const ACTION_BADGES: Record<string, { label: string; cls: string }> = {
  CREATE: { label: 'Creación', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  UPDATE: { label: 'Edición', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  DELETE: { label: 'Eliminación', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  STATUS_CHANGE: { label: 'Estado', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  APPROVE: { label: 'Aprobación', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  PAYMENT: { label: 'Cobro / Pago', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  RESTORE: { label: 'Restauración', cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  LOGIN: { label: 'Inicio sesión', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  TEMPLATE: { label: 'Plantilla', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
};

export const ENTITY_LABELS: Record<string, string> = {
  QUOTE: 'Presupuesto',
  OPPORTUNITY: 'Oportunidad',
  PROJECT: 'Proyecto',
  TASK: 'Tarea',
  TIME_LOG: 'Horas',
  MATERIAL: 'Material',
  INVOICE: 'Factura',
  EXPENSE: 'Gasto s/Factura',
  SUBSCRIPTION: 'Abono',
  USER: 'Usuario',
  CONFIG: 'Configuración',
};

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
