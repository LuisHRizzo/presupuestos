import { z } from 'zod';
import prisma from '../lib/prisma.js';
import {
  calcLinePricing,
  canViewRealCosts,
  round2,
} from '../lib/pricing.js';
import { buildDefaultProposalData } from '../services/proposalTemplateService.js';
import { generateOfferLetter } from '../services/offerLetterService.js';
import { logAudit } from '../lib/audit.js';

const QUOTE_STATUSES = ['DRAFT', 'SENT', 'APPROVED', 'REJECTED', 'EXPIRED'];
const SALE_MODES = ['IOTEC', 'VENTA_RAPIDA'];
const CURRENCIES = ['USD', 'ARS'];
const ITEM_TYPES = ['PRODUCT', 'SERVICE', 'EXTRA'];

const quoteItemInputSchema = z.object({
  itemType: z.enum(ITEM_TYPES),
  productId: z.coerce.number().int().positive().nullable().optional(),
  serviceId: z.coerce.number().int().positive().nullable().optional(),
  codigo: z.string().trim().optional(),
  descripcion: z.string().trim().optional(),
  marca: z.string().trim().nullable().optional(),
  unidad: z.string().trim().nullable().optional(),
  optionGroup: z.string().trim().max(80).nullable().optional(),
  costoBaseUsd: z.coerce.number().min(0).optional(),
  referenceMarkupPct: z.coerce.number().min(0).max(300).nullable().optional(),
  precioReferenciaUsd: z.coerce.number().min(0).optional(),
  ivaPct: z.coerce.number().min(0).max(100).optional(),
  descuentoPct: z.coerce.number().min(0).max(100).default(0),
  cantidad: z.coerce.number().int().min(1).default(1),
});

const createQuoteSchema = z.object({
  clientId: z.coerce.number().int().positive().nullable().optional(),
  opportunityId: z.coerce.number().int().positive().nullable().optional(),
  modalidad: z.enum(SALE_MODES).default('IOTEC'),
  currency: z.enum(CURRENCIES).default('USD'),
  exchangeRate: z.coerce.number().positive().optional(),
  referenceMarkupPct: z.coerce.number().min(0).max(300).optional(),
  sellerMarkupPct: z.coerce.number().min(0).max(300).default(0),
  projectName: z.string().trim().nullable().optional(),
  projectDescription: z.string().trim().nullable().optional(),
  scope: z.string().trim().nullable().optional(),
  outOfScope: z.string().trim().nullable().optional(),
  solution: z.string().trim().nullable().optional(),
  proposalData: z.record(z.unknown()).nullable().optional(),
  offerLetter: z.string().nullable().optional(),
  notes: z.string().trim().nullable().optional(),
  validUntil: z.string().datetime().nullable().optional(),
  items: z.array(quoteItemInputSchema).min(1, 'El presupuesto debe tener al menos un ítem.'),
});

const updateQuoteSchema = createQuoteSchema.partial().extend({
  items: z.array(quoteItemInputSchema).min(1).optional(),
});

const statusSchema = z.object({
  status: z.enum(QUOTE_STATUSES),
});

const cloneSchema = z.object({
  refreshPrices: z.boolean().default(false),
});

// ─────────────────────────────────────────────
// FUNCIONES PURAS DE CÁLCULO Y SANITIZACIÓN
// ─────────────────────────────────────────────
export function computeQuoteLinesAndTotals({
  resolvedItems,
  referenceMarkupPct = 30,
  sellerMarkupPct = 0,
  currency = 'USD',
  exchangeRate = 1,
}) {
  let subtotal = 0;
  let totalIva = 0;
  let total = 0;

  const items = resolvedItems.map((item) => {
    const itemRefPct =
      item.referenceMarkupPct !== null && item.referenceMarkupPct !== undefined
        ? Number(item.referenceMarkupPct)
        : referenceMarkupPct;

    const pricing = calcLinePricing({
      costoBaseUsd: item.costoBaseUsd,
      referenceMarkupPct: itemRefPct,
      sellerMarkupPct,
      exchangeRate,
      currency,
      ivaPct: item.ivaPct,
      cantidad: item.cantidad,
      descuentoPct: item.descuentoPct,
    });

    const lineIvaTotal = round2(pricing.totalLinea - pricing.subtotal);
    subtotal = round2(subtotal + pricing.subtotal);
    totalIva = round2(totalIva + lineIvaTotal);
    total = round2(total + pricing.totalLinea);

    return {
      itemType: item.itemType,
      productId: item.productId ?? null,
      serviceId: item.serviceId ?? null,
      codigo: item.codigo,
      descripcion: item.descripcion,
      marca: item.marca ?? null,
      unidad: item.unidad ?? null,
      optionGroup: item.optionGroup ? String(item.optionGroup).trim() : null,
      costoBaseUsd: round2(item.costoBaseUsd),
      referenceMarkupPct:
        item.referenceMarkupPct !== null && item.referenceMarkupPct !== undefined
          ? round2(item.referenceMarkupPct)
          : null,
      precioReferenciaUsd: pricing.precioReferenciaUsd,
      precioUnitario: pricing.precioUnitario,
      descuentoPct: round2(item.descuentoPct ?? 0),
      ivaPct: round2(item.ivaPct ?? 21),
      ivaAmount: pricing.ivaAmount,
      cantidad: item.cantidad,
      subtotal: pricing.subtotal,
      totalLinea: pricing.totalLinea,
    };
  });

  return { items, subtotal, totalIva, total };
}

export function sanitizeQuoteForRole(quote, role) {
  if (!quote) return null;

  const items = Array.isArray(quote.items) ? quote.items : [];
  const totalCostoUsd = round2(
    items.reduce((acc, i) => acc + (Number(i.costoBaseUsd) || 0) * (i.cantidad || 1), 0)
  );
  const totalReferenciaUsd = round2(
    items.reduce((acc, i) => acc + (Number(i.precioReferenciaUsd) || 0) * (i.cantidad || 1), 0)
  );

  if (canViewRealCosts(role)) {
    return {
      ...quote,
      internalMetrics: {
        totalCostoUsd,
        totalReferenciaUsd,
      },
    };
  }

  const { referenceMarkupPct: _hiddenRef, ...restQuote } = quote;
  return {
    ...restQuote,
    items: items.map(({ costoBaseUsd: _hiddenCost, referenceMarkupPct: _hiddenItemRef, ...restItem }) => restItem),
  };
}

export function sanitizePublicQuote(quote, companyConfig = {}) {
  if (!quote) return null;

  const items = (quote.items || []).map((item) => ({
    id: item.id,
    itemType: item.itemType,
    codigo: item.codigo,
    descripcion: item.descripcion,
    marca: item.marca,
    unidad: item.unidad,
    optionGroup: item.optionGroup,
    precioUnitario: item.precioUnitario,
    descuentoPct: item.descuentoPct,
    ivaPct: item.ivaPct,
    ivaAmount: item.ivaAmount,
    cantidad: item.cantidad,
    subtotal: item.subtotal,
    totalLinea: item.totalLinea,
  }));

  return {
    numero: quote.numero,
    version: quote.version,
    status: quote.status,
    modalidad: quote.modalidad,
    currency: quote.currency,
    exchangeRate: quote.exchangeRate,
    projectName: quote.projectName,
    projectDescription: quote.projectDescription,
    scope: quote.scope,
    outOfScope: quote.outOfScope,
    solution: quote.solution,
    proposalData: quote.proposalData,
    offerLetter: quote.offerLetter,
    notes: quote.notes,
    validUntil: quote.validUntil,
    subtotal: quote.subtotal,
    totalIva: quote.totalIva,
    total: quote.total,
    createdAt: quote.createdAt,
    client: quote.client
      ? {
          nombre: quote.client.nombre,
          cuit: quote.client.cuit,
          direccion: quote.client.direccion,
          telefono: quote.client.telefono,
          email: quote.client.email,
        }
      : null,
    agente: quote.user
      ? {
          nombre: quote.user.nombre,
          email: quote.user.email,
        }
      : null,
    company: {
      companyName: companyConfig.companyName || 'IOTEK SOLUCIONES S.A.',
      companyTagline:
        companyConfig.companyTagline ||
        'Soluciones en Seguridad, Control de Accesos y Domótica',
      companyCuit: companyConfig.companyCuit || '30-71830403-9',
      companyAddress:
        companyConfig.companyAddress ||
        'Ciudad Autónoma de Buenos Aires, República Argentina',
    },
    items,
  };
}

// ─────────────────────────────────────────────
// HELPERS DE RESOLUCIÓN Y NUMERACIÓN
// ─────────────────────────────────────────────
function canAccessQuote(quote, user) {
  return canViewRealCosts(user.role) || quote.userId === user.id;
}

async function generateNextQuoteNumber(tx) {
  const year = new Date().getFullYear();
  const prefix = `IOT-${year}-`;
  const last = await tx.quote.findFirst({
    where: { numero: { startsWith: prefix } },
    orderBy: { numero: 'desc' },
    select: { numero: true },
  });

  let nextSeq = 1;
  if (last?.numero) {
    const seqPart = parseInt(last.numero.slice(prefix.length), 10);
    if (!Number.isNaN(seqPart)) nextSeq = seqPart + 1;
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

function deriveCostFromRoleInput(item, userRole, refPct) {
  const isPrivileged = canViewRealCosts(userRole);
  if (isPrivileged && item.costoBaseUsd !== undefined) {
    return item.costoBaseUsd;
  }
  if (item.precioReferenciaUsd !== undefined) {
    const factor = 1 + (Number(refPct) || 0) / 100;
    return factor > 0 ? round2(item.precioReferenciaUsd / factor) : item.precioReferenciaUsd;
  }
  if (isPrivileged) return 0;
  return 0;
}

async function resolveInputItems(inputItems, userRole, refPct) {
  const productIds = [...new Set(inputItems.filter(i => i.itemType === 'PRODUCT' && i.productId).map(i => i.productId))];
  const serviceIds = [...new Set(inputItems.filter(i => i.itemType === 'SERVICE' && i.serviceId).map(i => i.serviceId))];

  const [products, services] = await Promise.all([
    productIds.length > 0 ? prisma.product.findMany({ where: { id: { in: productIds } } }) : [],
    serviceIds.length > 0 ? prisma.serviceItem.findMany({ where: { id: { in: serviceIds } } }) : [],
  ]);

  const productMap = new Map(products.map(p => [p.id, p]));
  const serviceMap = new Map(services.map(s => [s.id, s]));

  return inputItems.map((item, idx) => {
    if (item.itemType === 'PRODUCT') {
      if (!item.productId) {
        throw new Error(`Ítem #${idx + 1}: productId es requerido para tipo PRODUCT.`);
      }
      const prod = productMap.get(item.productId);
      if (!prod) {
        throw new Error(`Ítem #${idx + 1}: producto ID ${item.productId} no encontrado.`);
      }
      return {
        itemType: 'PRODUCT',
        productId: prod.id,
        serviceId: null,
        codigo: prod.codigo,
        descripcion: item.descripcion || prod.descripcion,
        marca: prod.marca,
        unidad: item.unidad || 'unidad',
        optionGroup: item.optionGroup ?? null,
        costoBaseUsd: prod.costoBaseUsd,
        referenceMarkupPct: canViewRealCosts(userRole) ? (item.referenceMarkupPct ?? null) : null,
        ivaPct: item.ivaPct ?? prod.iva ?? 21,
        descuentoPct: item.descuentoPct ?? 0,
        cantidad: item.cantidad || 1,
      };
    }

    if (item.itemType === 'SERVICE') {
      if (item.serviceId) {
        const srv = serviceMap.get(item.serviceId);
        if (!srv) {
          throw new Error(`Ítem #${idx + 1}: servicio ID ${item.serviceId} no encontrado.`);
        }
        const resolvedCost = srv.costoBaseUsd > 0
          ? srv.costoBaseUsd
          : deriveCostFromRoleInput(item, userRole, refPct);

        return {
          itemType: 'SERVICE',
          productId: null,
          serviceId: srv.id,
          codigo: srv.codigo,
          descripcion: item.descripcion || srv.descripcion,
          marca: null,
          unidad: item.unidad || srv.unidad,
          optionGroup: item.optionGroup ?? null,
          costoBaseUsd: resolvedCost,
          referenceMarkupPct: canViewRealCosts(userRole) ? (item.referenceMarkupPct ?? null) : null,
          ivaPct: item.ivaPct ?? srv.iva ?? 21,
          descuentoPct: item.descuentoPct ?? 0,
          cantidad: item.cantidad || 1,
        };
      }

      if (!item.descripcion) {
        throw new Error(`Ítem #${idx + 1}: descripción requerida para servicio manual.`);
      }
      return {
        itemType: 'SERVICE',
        productId: null,
        serviceId: null,
        codigo: item.codigo || 'SRV',
        descripcion: item.descripcion,
        marca: null,
        unidad: item.unidad || 'servicio',
        optionGroup: item.optionGroup ?? null,
        costoBaseUsd: deriveCostFromRoleInput(item, userRole, refPct),
        referenceMarkupPct: canViewRealCosts(userRole) ? (item.referenceMarkupPct ?? null) : null,
        ivaPct: item.ivaPct ?? 21,
        descuentoPct: item.descuentoPct ?? 0,
        cantidad: item.cantidad || 1,
      };
    }

    // EXTRA
    if (!item.descripcion) {
      throw new Error(`Ítem #${idx + 1}: descripción requerida para extra.`);
    }
    return {
      itemType: 'EXTRA',
      productId: null,
      serviceId: null,
      codigo: item.codigo || 'EXTRA',
      descripcion: item.descripcion,
      marca: item.marca || null,
      unidad: item.unidad || 'unidad',
      optionGroup: item.optionGroup ?? null,
      costoBaseUsd: deriveCostFromRoleInput(item, userRole, refPct),
      referenceMarkupPct: canViewRealCosts(userRole) ? (item.referenceMarkupPct ?? null) : null,
      ivaPct: item.ivaPct ?? 21,
      descuentoPct: item.descuentoPct ?? 0,
      cantidad: item.cantidad || 1,
    };
  });
}

// ─────────────────────────────────────────────
// HANDLERS HTTP
// ─────────────────────────────────────────────
export async function listQuotes(req, res) {
  try {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();
    const modalidad = String(req.query.modalidad || '').trim();
    const currency = String(req.query.currency || '').trim();
    const clientId = req.query.clientId ? parseInt(req.query.clientId, 10) : null;
    const filterUserId = req.query.userId && canViewRealCosts(req.user.role)
      ? parseInt(req.query.userId, 10)
      : null;

    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 20, 1), 100);

    const baseScope = canViewRealCosts(req.user.role)
      ? (filterUserId ? { userId: filterUserId } : {})
      : { userId: req.user.id };

    const where = {
      ...baseScope,
      ...(QUOTE_STATUSES.includes(status) ? { status } : {}),
      ...(SALE_MODES.includes(modalidad) ? { modalidad } : {}),
      ...(CURRENCIES.includes(currency) ? { currency } : {}),
      ...(clientId && !Number.isNaN(clientId) ? { clientId } : {}),
      ...(q
        ? {
            OR: [
              { numero: { contains: q, mode: 'insensitive' } },
              { projectName: { contains: q, mode: 'insensitive' } },
              { client: { nombre: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, quotes, groupedCounts] = await Promise.all([
      prisma.quote.count({ where }),
      prisma.quote.findMany({
        where,
        include: {
          client: { select: { id: true, nombre: true, cuit: true, email: true } },
          opportunity: { select: { id: true, title: true, stage: true } },
          user: { select: { id: true, nombre: true, email: true, role: true } },
          _count: { select: { items: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.quote.groupBy({
        by: ['status'],
        where: baseScope,
        _count: { status: true },
      }),
    ]);

    const summary = { DRAFT: 0, SENT: 0, APPROVED: 0, REJECTED: 0, EXPIRED: 0 };
    groupedCounts.forEach(g => { summary[g.status] = g._count.status; });

    res.json({
      items: quotes.map(qt => sanitizeQuoteForRole(qt, req.user.role)),
      total,
      page,
      pageSize,
      totalPages: Math.max(Math.ceil(total / pageSize), 1),
      summary,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function getQuote(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const quote = await prisma.quote.findUnique({
      where: { id },
      include: {
        client: true,
        opportunity: { select: { id: true, title: true, stage: true } },
        user: { select: { id: true, nombre: true, email: true, role: true } },
        managerApprovedBy: { select: { id: true, nombre: true } },
        items: { orderBy: { id: 'asc' } },
      },
    });

    if (!quote) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    if (!canAccessQuote(quote, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para ver este presupuesto.' });
    }

    res.json(sanitizeQuoteForRole(quote, req.user.role));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function createQuote(req, res) {
  try {
    const parsed = createQuoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = parsed.data;
    const config = await prisma.systemConfig.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });

    if (data.clientId) {
      const client = await prisma.client.findUnique({ where: { id: data.clientId } });
      if (!client) return res.status(404).json({ error: 'Cliente no encontrado.' });
      if (!canViewRealCosts(req.user.role) && client.ownerId !== req.user.id) {
        return res.status(403).json({ error: 'No tenés permisos para usar este cliente.' });
      }
    }

    if (data.opportunityId) {
      const opp = await prisma.opportunity.findUnique({ where: { id: data.opportunityId } });
      if (!opp) return res.status(404).json({ error: 'Oportunidad no encontrada.' });
      if (!canViewRealCosts(req.user.role) && opp.ownerId !== req.user.id) {
        return res.status(403).json({ error: 'No tenés permisos para vincular esta oportunidad.' });
      }
    }

    const referenceMarkupPct =
      canViewRealCosts(req.user.role) && data.referenceMarkupPct !== undefined
        ? data.referenceMarkupPct
        : config.referenceMarkupPct;
    const exchangeRate = data.currency === 'ARS'
      ? (data.exchangeRate ?? config.defaultUsdRate)
      : 1;

    const resolvedItems = await resolveInputItems(data.items, req.user.role, referenceMarkupPct);
    const computed = computeQuoteLinesAndTotals({
      resolvedItems,
      referenceMarkupPct,
      sellerMarkupPct: data.sellerMarkupPct,
      currency: data.currency,
      exchangeRate,
    });

    const defaultValidUntil = new Date();
    defaultValidUntil.setDate(defaultValidUntil.getDate() + (config.quoteValidityDays || 30));

    const created = await prisma.$transaction(async (tx) => {
      const numero = await generateNextQuoteNumber(tx);
      return tx.quote.create({
        data: {
          numero,
          version: 1,
          status: 'DRAFT',
          modalidad: data.modalidad,
          currency: data.currency,
          exchangeRate,
          referenceMarkupPct,
          sellerMarkupPct: data.sellerMarkupPct,
          projectName: data.projectName || null,
          projectDescription: data.projectDescription || null,
          scope: data.scope || null,
          outOfScope: data.outOfScope || null,
          solution: data.solution || null,
          proposalData: data.proposalData ?? undefined,
          offerLetter: data.offerLetter || null,
          notes: data.notes || null,
          validUntil: data.validUntil ? new Date(data.validUntil) : defaultValidUntil,
          subtotal: computed.subtotal,
          totalIva: computed.totalIva,
          total: computed.total,
          clientId: data.clientId || null,
          opportunityId: data.opportunityId || null,
          userId: req.user.id,
          items: { create: computed.items },
        },
        include: {
          client: true,
          opportunity: { select: { id: true, title: true, stage: true } },
          user: { select: { id: true, nombre: true, email: true, role: true } },
          items: { orderBy: { id: 'asc' } },
        },
      });
    });

    res.status(201).json(sanitizeQuoteForRole(created, req.user.role));
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'QUOTE',
      entityId: created.id,
      entityLabel: created.numero,
      opportunityId: created.opportunityId ?? null,
      summary: `${req.user.nombre} creó el presupuesto ${created.numero}${created.projectName ? ` (${created.projectName})` : ''}`,
    });
  } catch (error) {
    if (error.message?.includes('Ítem #')) {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: error.message });
  }
}

export async function updateQuote(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.quote.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!existing) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    if (!canAccessQuote(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para editar este presupuesto.' });
    }

    const parsed = updateQuoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = parsed.data;
    if (data.opportunityId) {
      const opp = await prisma.opportunity.findUnique({ where: { id: data.opportunityId } });
      if (!opp) return res.status(404).json({ error: 'Oportunidad no encontrada.' });
      if (!canViewRealCosts(req.user.role) && opp.ownerId !== req.user.id) {
        return res.status(403).json({ error: 'No tenés permisos para vincular esta oportunidad.' });
      }
    }
    const currency = data.currency ?? existing.currency;
    const sellerMarkupPct = data.sellerMarkupPct ?? existing.sellerMarkupPct;
    const referenceMarkupPct =
      canViewRealCosts(req.user.role) && data.referenceMarkupPct !== undefined
        ? data.referenceMarkupPct
        : existing.referenceMarkupPct;
    const exchangeRate = currency === 'ARS'
      ? (data.exchangeRate ?? (existing.exchangeRate > 1 ? existing.exchangeRate : 1200))
      : 1;

    let computed = null;
    if (data.items) {
      const resolvedItems = await resolveInputItems(data.items, req.user.role, referenceMarkupPct);
      computed = computeQuoteLinesAndTotals({
        resolvedItems,
        referenceMarkupPct,
        sellerMarkupPct,
        currency,
        exchangeRate,
      });
    } else if (
      data.currency !== undefined ||
      data.exchangeRate !== undefined ||
      data.sellerMarkupPct !== undefined ||
      (canViewRealCosts(req.user.role) && data.referenceMarkupPct !== undefined)
    ) {
      computed = computeQuoteLinesAndTotals({
        resolvedItems: existing.items,
        referenceMarkupPct,
        sellerMarkupPct,
        currency,
        exchangeRate,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (computed) {
        await tx.quoteItem.deleteMany({ where: { quoteId: id } });
      }

      return tx.quote.update({
        where: { id },
        data: {
          ...(data.clientId !== undefined ? { clientId: data.clientId } : {}),
          ...(data.opportunityId !== undefined ? { opportunityId: data.opportunityId } : {}),
          ...(data.modalidad !== undefined ? { modalidad: data.modalidad } : {}),
          currency,
          exchangeRate,
          referenceMarkupPct,
          sellerMarkupPct,
          ...(data.projectName !== undefined ? { projectName: data.projectName } : {}),
          ...(data.projectDescription !== undefined ? { projectDescription: data.projectDescription } : {}),
          ...(data.scope !== undefined ? { scope: data.scope } : {}),
          ...(data.outOfScope !== undefined ? { outOfScope: data.outOfScope } : {}),
          ...(data.solution !== undefined ? { solution: data.solution } : {}),
          ...(data.proposalData !== undefined ? { proposalData: data.proposalData } : {}),
          ...(data.offerLetter !== undefined ? { offerLetter: data.offerLetter } : {}),
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
          ...(data.validUntil !== undefined ? { validUntil: data.validUntil ? new Date(data.validUntil) : null } : {}),
          ...(computed
            ? {
                subtotal: computed.subtotal,
                totalIva: computed.totalIva,
                total: computed.total,
                items: { create: computed.items },
              }
            : {}),
        },
        include: {
          client: true,
          opportunity: { select: { id: true, title: true, stage: true } },
          user: { select: { id: true, nombre: true, email: true, role: true } },
          items: { orderBy: { id: 'asc' } },
        },
      });
    });

    res.json(sanitizeQuoteForRole(updated, req.user.role));
  } catch (error) {
    if (error.message?.includes('Ítem #')) {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: error.message });
  }
}

export async function updateQuoteStatus(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.quote.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    if (!canAccessQuote(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para cambiar este estado.' });
    }

    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Estado inválido.' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const quote = await tx.quote.update({
        where: { id },
        data: { status: parsed.data.status },
        include: {
          client: true,
          opportunity: { select: { id: true, title: true, stage: true } },
          user: { select: { id: true, nombre: true, email: true, role: true } },
          items: { orderBy: { id: 'asc' } },
        },
      });

      if (existing.opportunityId) {
        const opp = await tx.opportunity.findUnique({ where: { id: existing.opportunityId } });
        if (opp) {
          if (parsed.data.status === 'SENT' && (opp.stage === 'LEAD' || opp.stage === 'RELEVAMIENTO')) {
            await tx.opportunity.update({
              where: { id: opp.id },
              data: {
                stage: 'COTIZACION',
                probability: 50,
                ...(opp.estimatedAmount === 0
                  ? { estimatedAmount: quote.total, currency: quote.currency }
                  : {}),
              },
            });
          } else if (parsed.data.status === 'APPROVED') {
            await tx.opportunity.update({
              where: { id: opp.id },
              data: {
                stage: 'GANADA',
                probability: 100,
                wonAt: opp.wonAt || new Date(),
                estimatedAmount: quote.total,
                currency: quote.currency,
              },
            });
          }
        }
      }

      return quote;
    });

    await logAudit(req, {
      action: parsed.data.status === 'APPROVED' ? 'APPROVE' : 'STATUS_CHANGE',
      entityType: 'QUOTE',
      entityId: updated.id,
      entityLabel: updated.numero,
      opportunityId: updated.opportunityId ?? null,
      summary: `${req.user.nombre} cambió el presupuesto ${updated.numero} de ${existing.status} a ${updated.status}`,
      changes: { status: { before: existing.status, after: updated.status } },
    });

    res.json(sanitizeQuoteForRole(updated, req.user.role));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function cloneQuote(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const parsed = cloneSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: 'Parámetros inválidos.' });

    const original = await prisma.quote.findUnique({
      where: { id },
      include: { items: { orderBy: { id: 'asc' } } },
    });
    if (!original) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    if (!canAccessQuote(original, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para clonar este presupuesto.' });
    }

    const config = await prisma.systemConfig.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });

    let referenceMarkupPct = original.referenceMarkupPct;
    let resolvedItems = original.items;

    if (parsed.data.refreshPrices) {
      referenceMarkupPct = config.referenceMarkupPct;
      const productIds = original.items.filter(i => i.productId).map(i => i.productId);
      const serviceIds = original.items.filter(i => i.serviceId).map(i => i.serviceId);

      const [products, services] = await Promise.all([
        productIds.length ? prisma.product.findMany({ where: { id: { in: productIds } } }) : [],
        serviceIds.length ? prisma.serviceItem.findMany({ where: { id: { in: serviceIds } } }) : [],
      ]);
      const pMap = new Map(products.map(p => [p.id, p]));
      const sMap = new Map(services.map(s => [s.id, s]));

      resolvedItems = original.items.map(i => {
        if (i.itemType === 'PRODUCT' && i.productId && pMap.has(i.productId)) {
          const p = pMap.get(i.productId);
          return { ...i, costoBaseUsd: p.costoBaseUsd, ivaPct: p.iva };
        }
        if (i.itemType === 'SERVICE' && i.serviceId && sMap.has(i.serviceId)) {
          const s = sMap.get(i.serviceId);
          return {
            ...i,
            costoBaseUsd: s.costoBaseUsd > 0 ? s.costoBaseUsd : i.costoBaseUsd,
            ivaPct: s.iva,
          };
        }
        return i;
      });
    }

    const computed = computeQuoteLinesAndTotals({
      resolvedItems,
      referenceMarkupPct,
      sellerMarkupPct: original.sellerMarkupPct,
      currency: original.currency,
      exchangeRate: original.exchangeRate,
    });

    const validUntil = new Date();
    validUntil.setDate(validUntil.getDate() + (config.quoteValidityDays || 30));

    const cloned = await prisma.$transaction(async (tx) => {
      const numero = await generateNextQuoteNumber(tx);
      return tx.quote.create({
        data: {
          numero,
          version: original.version + 1,
          parentQuoteId: original.id,
          status: 'DRAFT',
          modalidad: original.modalidad,
          currency: original.currency,
          exchangeRate: original.exchangeRate,
          referenceMarkupPct,
          sellerMarkupPct: original.sellerMarkupPct,
          projectName: original.projectName,
          projectDescription: original.projectDescription,
          scope: original.scope,
          outOfScope: original.outOfScope,
          solution: original.solution,
          proposalData: original.proposalData ?? undefined,
          offerLetter: original.offerLetter,
          notes: original.notes,
          validUntil,
          subtotal: computed.subtotal,
          totalIva: computed.totalIva,
          total: computed.total,
          clientId: original.clientId,
          opportunityId: original.opportunityId,
          userId: req.user.id,
          items: { create: computed.items },
        },
        include: {
          client: true,
          opportunity: { select: { id: true, title: true, stage: true } },
          user: { select: { id: true, nombre: true, email: true, role: true } },
          items: { orderBy: { id: 'asc' } },
        },
      });
    });

    res.status(201).json(sanitizeQuoteForRole(cloned, req.user.role));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function deleteQuote(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.quote.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    if (!canAccessQuote(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para eliminar este presupuesto.' });
    }
    if (!canViewRealCosts(req.user.role) && existing.status !== 'DRAFT') {
      return res.status(400).json({ error: 'Solo podés eliminar presupuestos en borrador.' });
    }

    await prisma.quote.delete({ where: { id } });
    await logAudit(req, {
      action: 'DELETE',
      entityType: 'QUOTE',
      entityId: id,
      entityLabel: existing.numero,
      opportunityId: existing.opportunityId ?? null,
      summary: `${req.user.nombre} eliminó el presupuesto ${existing.numero}`,
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function generateQuoteProposalTemplate(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const [quote, config] = await Promise.all([
      prisma.quote.findUnique({
        where: { id },
        include: {
          client: true,
          user: { select: { id: true, nombre: true, email: true, role: true } },
          items: { orderBy: { id: 'asc' } },
        },
      }),
      prisma.systemConfig.findUnique({ where: { id: 1 } }),
    ]);

    if (!quote) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    if (!canAccessQuote(quote, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos sobre este presupuesto.' });
    }

    const proposalData = buildDefaultProposalData(quote, config || {});

    const updated = await prisma.quote.update({
      where: { id },
      data: { proposalData },
      include: {
        client: true,
        user: { select: { id: true, nombre: true, email: true, role: true } },
        items: { orderBy: { id: 'asc' } },
      },
    });

    res.json({
      proposalData,
      quote: sanitizeQuoteForRole(updated, req.user.role),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

const generateOfferLetterSchema = z.object({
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
      })
    )
    .min(1, 'El presupuesto debe tener al menos un ítem.'),
  subtotal: z.coerce.number().min(0),
  totalIva: z.coerce.number().min(0),
  total: z.coerce.number().min(0),
});

export async function generateOfferLetterHandler(req, res) {
  try {
    const parsed = generateOfferLetterSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const config = await prisma.systemConfig.findUnique({ where: { id: 1 } });
    const offerLetter = await generateOfferLetter(parsed.data, config || {});

    if (parsed.data.quoteId) {
      const existing = await prisma.quote.findUnique({ where: { id: parsed.data.quoteId } });
      if (existing && canAccessQuote(existing, req.user)) {
        await prisma.quote.update({
          where: { id: existing.id },
          data: { offerLetter },
        });
      }
    }

    res.json({ offerLetter });
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: error.message });
  }
}

// ── GET /api/public/quotes/:shareToken (sin auth) ──────
export async function getPublicQuote(req, res) {
  try {
    const shareToken = String(req.params.shareToken || '').trim();
    if (!shareToken) return res.status(400).json({ error: 'Token requerido.' });

    const [quote, config] = await Promise.all([
      prisma.quote.findUnique({
        where: { shareToken },
        include: {
          client: true,
          user: { select: { nombre: true, email: true } },
          items: { orderBy: { id: 'asc' } },
        },
      }),
      prisma.systemConfig.findUnique({ where: { id: 1 } }),
    ]);

    if (!quote) return res.status(404).json({ error: 'Propuesta no encontrada.' });

    res.json(sanitizePublicQuote(quote, config || {}));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

const managerApproveSchema = z.object({
  approved: z.boolean(),
  notes: z.string().trim().max(500).nullable().optional(),
});

// ── POST /api/quotes/:id/manager-approve ───────────────
export async function toggleManagerApproval(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.quote.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Presupuesto no encontrado.' });

    const parsed = managerApproveSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const { approved, notes } = parsed.data;
    const updated = await prisma.quote.update({
      where: { id },
      data: {
        managerApproved: approved,
        managerApprovedAt: approved ? new Date() : null,
        managerApprovedById: approved ? req.user.id : null,
        managerApprovalNotes: notes ?? null,
      },
      include: {
        client: true,
        opportunity: { select: { id: true, title: true, stage: true } },
        user: { select: { id: true, nombre: true, email: true, role: true } },
        managerApprovedBy: { select: { id: true, nombre: true } },
        items: { orderBy: { id: 'asc' } },
      },
    });

    await logAudit(req, {
      action: approved ? 'APPROVE' : 'UPDATE',
      entityType: 'QUOTE',
      entityId: updated.id,
      entityLabel: updated.numero,
      opportunityId: updated.opportunityId ?? null,
      summary: `${req.user.nombre} ${approved ? 'autorizó internamente' : 'revocó la autorización interna de'} el presupuesto ${updated.numero}`,
      changes: {
        managerApproved: { before: existing.managerApproved, after: approved },
      },
    });

    res.json(sanitizeQuoteForRole(updated, req.user.role));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
