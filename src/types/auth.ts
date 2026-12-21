import type { Role } from './common';

export interface User {
  id: number;
  nombre: string;
  email: string;
  role: Role;
  defaultMarkupPct: number;
  commissionPct?: number;
  commissionOnAllProjects?: boolean;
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
  dolibarrUrl?: string | null;
  dolibarrConfigured?: boolean;
  updatedAt?: string;
}
