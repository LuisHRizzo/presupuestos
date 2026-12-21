import type { GanttTemplateKey, ProjectPhase, ProjectTask, TaskStatus } from '../../types';

export interface GanttRow {
  type: 'phase' | 'task';
  key: string;
  phase?: ProjectPhase;
  task?: ProjectTask;
}

export interface GanttDragState {
  taskId: number;
  mode: 'move' | 'resize';
  startX: number;
  origStartMs: number;
  origEndMs: number;
  deltaDays: number;
}

export const ROW_HEIGHT = 40;
export const DAY_MS = 24 * 60 * 60 * 1000;

export function parseUtcDayMs(iso: string): number {
  const ymd = iso.slice(0, 10);
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 12, 0, 0);
}

export function todayUtcMs(): number {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
}

export function formatUtcYmd(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function diffDays(aMs: number, bMs: number): number {
  return Math.round((aMs - bMs) / DAY_MS);
}

export const BAR_COLORS: Record<TaskStatus, { bg: string; fill: string }> = {
  PENDIENTE: { bg: 'bg-slate-400', fill: 'bg-slate-600' },
  EN_PROGRESO: { bg: 'bg-sky-400', fill: 'bg-sky-600' },
  BLOQUEADA: { bg: 'bg-rose-400', fill: 'bg-rose-600' },
  COMPLETADA: { bg: 'bg-emerald-400', fill: 'bg-emerald-600' },
};

export const TEMPLATE_OPTIONS: { key: GanttTemplateKey; label: string; desc: string }[] = [
  {
    key: 'CCTV_ESTANDAR',
    label: 'Instalación CCTV Estándar',
    desc: '4 fases, 7 tareas encadenadas (14 días est.)',
  },
  {
    key: 'CONTROL_ACCESOS',
    label: 'Control de Accesos',
    desc: '3 fases, 5 tareas encadenadas (11 días est.)',
  },
  {
    key: 'DOMOTICA',
    label: 'Proyecto de Domótica',
    desc: '3 fases, 5 tareas encadenadas (15 días est.)',
  },
];
