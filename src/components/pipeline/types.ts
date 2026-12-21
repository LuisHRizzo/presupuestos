import type { Opportunity, OpportunityMetrics, Role } from '../../types';

export interface PipelineOwner {
  id: number;
  nombre: string;
  email: string;
  role: Role;
}

export interface StagePromptState {
  opp: Opportunity;
  targetStage: 'GANADA' | 'PERDIDA';
}

export const LOST_REASON_OPTIONS = [
  'Precio',
  'Plazo de entrega / obra',
  'Competencia',
  'Sin respuesta del cliente',
  'Proyecto cancelado / postergado',
  'Otro',
];

export const EMPTY_METRICS: OpportunityMetrics = {
  openCount: 0,
  wonCount: 0,
  lostCount: 0,
  conversionRatePct: 0,
  openTotalUsd: 0,
  openTotalArs: 0,
  weightedUsd: 0,
  weightedArs: 0,
  overdueFollowUps: 0,
  expiringQuotes: 0,
};

export function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

export function isOverdue(iso: string | null | undefined): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() < Date.now();
}
