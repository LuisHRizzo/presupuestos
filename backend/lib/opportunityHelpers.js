import { z } from 'zod';
import { canViewRealCosts } from './pricing.js';

export const OPPORTUNITY_STAGES = [
  'LEAD',
  'RELEVAMIENTO',
  'COTIZACION',
  'NEGOCIACION',
  'GANADA',
  'PERDIDA',
];

export const OPEN_STAGES = new Set(['LEAD', 'RELEVAMIENTO', 'COTIZACION', 'NEGOCIACION']);

export const STAGE_DEFAULT_PROBABILITY = {
  LEAD: 10,
  RELEVAMIENTO: 25,
  COTIZACION: 50,
  NEGOCIACION: 75,
  GANADA: 100,
  PERDIDA: 0,
};

export const STAGE_LABELS = {
  LEAD: 'Nuevo Lead',
  RELEVAMIENTO: 'Relevamiento / Visita Técnica',
  COTIZACION: 'Cotización Enviada',
  NEGOCIACION: 'Negociación',
  GANADA: 'Ganada',
  PERDIDA: 'Perdida',
};

export const ACTIVITY_TYPES = ['LLAMADA', 'WHATSAPP', 'VISITA_TECNICA', 'REUNION', 'EMAIL', 'NOTA'];

export const CURRENCIES = ['USD', 'ARS'];

export const optionalDateSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val.trim() === '') return null;
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return 'INVALID_DATE';
    return d;
  })
  .refine((val) => val !== 'INVALID_DATE', { message: 'Formato de fecha inválido.' });

export const createOpportunitySchema = z.object({
  title: z.string().trim().min(2, 'El título de la oportunidad es requerido'),
  clientId: z.coerce.number().int().positive('El cliente es requerido'),
  contactId: z.coerce.number().int().positive().nullable().optional(),
  ownerId: z.coerce.number().int().positive().optional(),
  stage: z.enum(OPPORTUNITY_STAGES).default('LEAD'),
  probability: z.coerce.number().int().min(0).max(100).optional(),
  estimatedAmount: z.coerce.number().min(0).default(0),
  currency: z.enum(CURRENCIES).default('USD'),
  source: z.string().trim().max(120).nullable().optional(),
  expectedCloseDate: optionalDateSchema,
  nextFollowUpAt: optionalDateSchema,
  notes: z.string().trim().nullable().optional(),
  hasPurchaseOrder: z.boolean().optional(),
  purchaseOrderNumber: z.string().trim().max(120).nullable().optional(),
  purchaseOrderDate: optionalDateSchema,
});

export const updateOpportunitySchema = createOpportunitySchema.partial().extend({
  lostReason: z.string().trim().max(500).nullable().optional(),
  wonAt: optionalDateSchema,
});

export const updateStageSchema = z.object({
  stage: z.enum(OPPORTUNITY_STAGES),
  probability: z.coerce.number().int().min(0).max(100).optional(),
  lostReason: z.string().trim().max(500).nullable().optional(),
  hasPurchaseOrder: z.boolean().optional(),
  purchaseOrderNumber: z.string().trim().max(120).nullable().optional(),
  purchaseOrderDate: optionalDateSchema,
});

export const createActivitySchema = z.object({
  type: z.enum(ACTIVITY_TYPES).default('NOTA'),
  summary: z.string().trim().min(2, 'El resumen de la actividad es requerido'),
  dueAt: optionalDateSchema,
  completed: z.boolean().default(true),
  nextFollowUpAt: optionalDateSchema,
});

export const updateActivitySchema = z.object({
  type: z.enum(ACTIVITY_TYPES).optional(),
  summary: z.string().trim().min(2).optional(),
  dueAt: optionalDateSchema,
  completed: z.boolean().optional(),
});

export const preventaSchema = z.object({
  action: z.enum(['save', 'complete', 'reopen']).default('save'),
  customerNeed: z.string().trim().nullable().optional(),
  siteScope: z.string().trim().nullable().optional(),
  existingInfrastructure: z.string().trim().nullable().optional(),
  connectivityPower: z.string().trim().nullable().optional(),
  risks: z.string().trim().nullable().optional(),
  fieldVisitRequired: z.boolean().optional(),
  visitDate: optionalDateSchema,
  evidenceSummary: z.string().trim().nullable().optional(),
});

export function canAccessOpportunity(opp, user) {
  return canViewRealCosts(user.role) || opp.ownerId === user.id;
}

export const opportunityListInclude = {
  client: {
    select: {
      id: true,
      nombre: true,
      telefono: true,
      email: true,
    },
  },
  contact: {
    select: {
      id: true,
      nombre: true,
      cargo: true,
      telefono: true,
      email: true,
    },
  },
  owner: {
    select: {
      id: true,
      nombre: true,
      email: true,
    },
  },
  quotes: {
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      numero: true,
      version: true,
      status: true,
      total: true,
      currency: true,
      validUntil: true,
      createdAt: true,
    },
  },
  projects: {
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
    },
  },
  _count: {
    select: {
      quotes: true,
      activities: true,
    },
  },
};
