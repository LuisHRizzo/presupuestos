import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { canViewRealCosts, sanitizeServiceForRole } from '../lib/pricing.js';
import { pushServiceToDolibarr, runAutoSyncToDolibarr } from '../services/dolibarrService.js';

const serviceCreateSchema = z.object({
  codigo: z.string().trim().min(1, 'Código requerido'),
  descripcion: z.string().trim().min(1, 'Descripción requerida'),
  tipo: z.string().trim().min(1, 'Tipo requerido'),
  costoBaseUsd: z.coerce.number().min(0).optional(),
  precio: z.coerce.number().min(0).optional(),
  iva: z.coerce.number().min(0).max(100).default(21),
  unidad: z.string().trim().min(1, 'Unidad requerida'),
});

const serviceUpdateSchema = z.object({
  codigo: z.string().trim().min(1).optional(),
  descripcion: z.string().trim().min(1).optional(),
  tipo: z.string().trim().min(1).optional(),
  costoBaseUsd: z.coerce.number().min(0).optional(),
  precio: z.coerce.number().min(0).optional(),
  iva: z.coerce.number().min(0).max(100).optional(),
  unidad: z.string().trim().min(1).optional(),
  activo: z.boolean().optional(),
});

async function getPricingConfig() {
  const config = await prisma.systemConfig.findUnique({ where: { id: 1 } });
  return {
    refPct: config?.referenceMarkupPct ?? 30,
    staleDays: config?.priceStaleDays ?? 60,
  };
}

// ─────────────────────────────────────────────
// SERVICE ITEMS
// ─────────────────────────────────────────────
export async function listServices(req, res) {
  try {
    const includeInactive = req.query.includeInactive === 'true' && canViewRealCosts(req.user.role);
    const [{ refPct, staleDays }, services] = await Promise.all([
      getPricingConfig(),
      prisma.serviceItem.findMany({
        where: includeInactive ? {} : { activo: true },
        orderBy: [{ tipo: 'asc' }, { descripcion: 'asc' }],
      }),
    ]);

    res.json(services.map((s) => sanitizeServiceForRole(s, req.user.role, refPct, staleDays)));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function createService(req, res) {
  try {
    const parsed = serviceCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const { codigo, descripcion, tipo, costoBaseUsd, precio, iva, unidad } = parsed.data;
    const resolvedCost = costoBaseUsd ?? precio ?? 0;

    const service = await prisma.serviceItem.create({
      data: {
        codigo,
        descripcion,
        tipo,
        costoBaseUsd: resolvedCost,
        iva,
        unidad,
      },
    });

    const { refPct, staleDays } = await getPricingConfig();
    res.status(201).json(sanitizeServiceForRole(service, req.user.role, refPct, staleDays));
    runAutoSyncToDolibarr(`service:${service.id}`, () => pushServiceToDolibarr(service.id));
  } catch (error) {
    if (error.code === 'P2002') {
      return res
        .status(409)
        .json({ error: `Ya existe un servicio con código "${req.body.codigo}"` });
    }
    res.status(500).json({ error: error.message });
  }
}

export async function updateService(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const parsed = serviceUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = { ...parsed.data };
    if (data.precio !== undefined && data.costoBaseUsd === undefined) {
      data.costoBaseUsd = data.precio;
    }
    delete data.precio;

    if (data.costoBaseUsd !== undefined) {
      data.priceUpdatedAt = new Date();
    }

    const service = await prisma.serviceItem.update({
      where: { id },
      data,
    });

    const { refPct, staleDays } = await getPricingConfig();
    res.json(sanitizeServiceForRole(service, req.user.role, refPct, staleDays));
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Servicio no encontrado.' });
    if (error.code === 'P2002') return res.status(409).json({ error: 'Código duplicado.' });
    res.status(500).json({ error: error.message });
  }
}

export async function deleteService(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    await prisma.serviceItem.update({
      where: { id },
      data: { activo: false },
    });
    res.json({ success: true });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Servicio no encontrado.' });
    res.status(500).json({ error: error.message });
  }
}

export { createKit, deleteKit, listKits, updateKit } from './kitController.js';

// ─────────────────────────────────────────────
// SEED de servicios tabulados IOTEC
// ─────────────────────────────────────────────
export async function seedServices(req, res) {
  const serviciosDefault = [
    {
      codigo: 'SRV-SOP-5H',
      descripcion: 'Pack Soporte Básico 5 horas',
      tipo: 'HORAS_SOPORTE',
      costoBaseUsd: 0,
      iva: 21,
      unidad: 'pack',
    },
    {
      codigo: 'SRV-SOP-20H',
      descripcion: 'Pack Soporte Avanzado 20 horas',
      tipo: 'HORAS_SOPORTE',
      costoBaseUsd: 0,
      iva: 21,
      unidad: 'pack',
    },
    {
      codigo: 'SRV-ING-H',
      descripcion: 'Hora de Ingeniería y Desarrollo',
      tipo: 'INGENIERIA',
      costoBaseUsd: 0,
      iva: 21,
      unidad: 'hora',
    },
    {
      codigo: 'SRV-INST-JOR',
      descripcion: 'Jornada de Instalación (8hs)',
      tipo: 'JORNADA_INSTALACION',
      costoBaseUsd: 0,
      iva: 21,
      unidad: 'jornada',
    },
    {
      codigo: 'SRV-INST-MED',
      descripcion: 'Media Jornada de Instalación (4hs)',
      tipo: 'JORNADA_INSTALACION',
      costoBaseUsd: 0,
      iva: 21,
      unidad: 'media jornada',
    },
    {
      codigo: 'SRV-PUESTA',
      descripcion: 'Puesta en Marcha y Configuración',
      tipo: 'INGENIERIA',
      costoBaseUsd: 0,
      iva: 21,
      unidad: 'servicio',
    },
    {
      codigo: 'SRV-CAP-H',
      descripcion: 'Hora de Capacitación al Usuario',
      tipo: 'INGENIERIA',
      costoBaseUsd: 0,
      iva: 21,
      unidad: 'hora',
    },
  ];

  const results = { creados: 0, existentes: 0 };

  for (const s of serviciosDefault) {
    const existing = await prisma.serviceItem.findUnique({ where: { codigo: s.codigo } });
    if (!existing) {
      await prisma.serviceItem.create({ data: s });
      results.creados++;
    } else {
      results.existentes++;
    }
  }

  res.json({ success: true, ...results });
}
