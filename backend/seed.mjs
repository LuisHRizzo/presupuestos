// seed.mjs — Seed idempotente de configuración, admin inicial y servicios IOTEC
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import prisma from './lib/prisma.js';

async function seedSystemConfig() {
  await prisma.systemConfig.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      referenceMarkupPct: 30,
      defaultUsdRate: 1200,
    },
  });
  console.log('✅ SystemConfig verificado (recargo referencia default: 30%).');
}

async function seedInitialAdmin() {
  const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
  if (adminCount > 0) {
    console.log('✅ Usuario ADMIN existente verificado.');
    return;
  }

  const email = (process.env.ADMIN_EMAIL || 'admin@iotek.com.ar').trim().toLowerCase();
  const nombre = (process.env.ADMIN_NAME || 'Administrador IOTEK').trim();
  const passwordPlain = process.env.ADMIN_PASSWORD;
  if (!passwordPlain) throw new Error('ADMIN_PASSWORD is required for initial setup');
  const password = await bcrypt.hash(passwordPlain, 10);

  await prisma.user.create({
    data: {
      nombre,
      email,
      password,
      role: 'ADMIN',
      defaultMarkupPct: 0,
      activo: true,
    },
  });
  console.log(`✅ Primer ADMIN creado: ${email}`);
}

async function seedDefaultServices() {
  const servicios = [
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

  let creados = 0;
  for (const s of servicios) {
    const exists = await prisma.serviceItem.findUnique({ where: { codigo: s.codigo } });
    if (!exists) {
      await prisma.serviceItem.create({ data: s });
      creados++;
    }
  }

  console.log(`✅ Servicios IOTEC listos. Nuevos: ${creados}`);
}

async function seedDefaultSuppliers() {
  const defaults = ['BIGDIPPER', 'HIKVISION', 'ACUBOX', 'MANUAL'];
  for (const nombre of defaults) {
    await prisma.supplier.upsert({
      where: { nombre },
      update: {},
      create: { nombre },
    });
  }
  console.log('✅ Proveedores iniciales verificados.');
}

try {
  await seedSystemConfig();
  await seedInitialAdmin();
  await seedDefaultServices();
  await seedDefaultSuppliers();
} finally {
  await prisma.$disconnect();
}
