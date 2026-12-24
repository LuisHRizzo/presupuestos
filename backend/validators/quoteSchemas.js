import { z } from 'zod';

export const QUOTE_STATUSES = ['DRAFT', 'SENT', 'APPROVED', 'REJECTED', 'EXPIRED'];
export const DOCUMENT_TYPES = ['PRESUPUESTO', 'CARTA_OFERTA'];
export const SALE_MODES = ['IOTEC', 'VENTA_RAPIDA'];
export const CURRENCIES = ['USD', 'ARS'];
export const ITEM_TYPES = ['PRODUCT', 'SERVICE', 'EXTRA'];

export const quoteItemInputSchema = z.object({
  itemType: z.enum(ITEM_TYPES),
  productId: z.coerce.number().int().positive().nullable().optional(),
  serviceId: z.coerce.number().int().positive().nullable().optional(),
  codigo: z.string().trim().optional(),
  descripcion: z.string().trim().optional(),
  marca: z.string().trim().nullable().optional(),
  unidad: z.string().trim().nullable().optional(),
  optionGroup: z.string().trim().max(80).nullable().optional(),
  costoBaseUsd: z.coerce.number().min(0).optional(),
  referenceMarkupPct: z.coerce.number().min(0).nullable().optional(),
  precioReferenciaUsd: z.coerce.number().min(0).optional(),
  ivaPct: z.coerce.number().min(0).max(100).optional(),
  descuentoPct: z.coerce.number().min(0).max(100).default(0),
  cantidad: z.coerce.number().int().min(1).default(1),
});

export const createQuoteSchema = z.object({
  clientId: z.coerce.number().int().positive().nullable().optional(),
  opportunityId: z.coerce.number().int().positive().nullable().optional(),
  userId: z.coerce.number().int().positive().optional(),
  documentType: z.enum(DOCUMENT_TYPES).default('PRESUPUESTO'),
  modalidad: z.enum(SALE_MODES).default('IOTEC'),
  currency: z.enum(CURRENCIES).default('USD'),
  exchangeRate: z.coerce.number().positive().optional(),
  referenceMarkupPct: z.coerce.number().min(0).optional(),
  sellerMarkupPct: z.coerce.number().min(0).default(0),
  projectName: z.string().trim().nullable().optional(),
  projectDescription: z.string().trim().nullable().optional(),
  objectives: z.string().trim().nullable().optional(),
  scope: z.string().trim().nullable().optional(),
  outOfScope: z.string().trim().nullable().optional(),
  solution: z.string().trim().nullable().optional(),
  paymentTerms: z.string().trim().max(500).nullable().optional(),
  deliveryTime: z.string().trim().max(500).nullable().optional(),
  warrantyTerms: z.string().trim().max(1000).nullable().optional(),
  combineOptionTotals: z.boolean().default(false),
  selectedOptionGroup: z.string().trim().max(80).nullable().optional(),
  proposalData: z.record(z.unknown()).nullable().optional(),
  offerLetter: z.string().nullable().optional(),
  notes: z.string().trim().nullable().optional(),
  validUntil: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Fecha de validez inválida.')
    .nullable()
    .optional(),
  items: z.array(quoteItemInputSchema).min(1, 'El presupuesto debe tener al menos un ítem.'),
});

export const updateQuoteSchema = createQuoteSchema.partial().extend({
  items: z.array(quoteItemInputSchema).min(1).optional(),
});

export const statusSchema = z.object({
  status: z.enum(QUOTE_STATUSES),
  selectedOptionGroup: z.string().trim().max(80).nullable().optional(),
});

export const cloneSchema = z.object({
  refreshPrices: z.boolean().default(false),
});

export const generateOfferLetterSchema = z.object({
  quoteId: z.coerce.number().int().positive().optional(),
  numero: z.string().nullable().optional(),
  modalidad: z.enum(SALE_MODES).default('IOTEC'),
  currency: z.enum(CURRENCIES).default('USD'),
  projectName: z.string().nullable().optional(),
  projectDescription: z.string().nullable().optional(),
  scope: z.string().nullable().optional(),
  outOfScope: z.string().nullable().optional(),
  solution: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  combineOptionTotals: z.boolean().default(false),
  selectedOptionGroup: z.string().trim().max(80).nullable().optional(),
  client: z
    .object({
      nombre: z.string().optional(),
      cuit: z.string().nullable().optional(),
      direccion: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  items: z
    .array(
      z.object({
        descripcion: z.string(),
        cantidad: z.coerce.number().int().min(1).default(1),
        unidad: z.string().nullable().optional(),
        optionGroup: z.string().nullable().optional(),
        precioUnitario: z.coerce.number().min(0),
        ivaPct: z.coerce.number().min(0).default(21),
        totalLinea: z.coerce.number().min(0),
      }),
    )
    .min(1, 'El presupuesto debe tener al menos un ítem.'),
  subtotal: z.coerce.number().min(0),
  totalIva: z.coerce.number().min(0),
  total: z.coerce.number().min(0),
});

export const generateBudgetContentSchema = generateOfferLetterSchema.extend({
  objectives: z.string().nullable().optional(),
});

export const managerApproveSchema = z.object({
  approved: z.boolean(),
  notes: z.string().trim().max(500).nullable().optional(),
});
