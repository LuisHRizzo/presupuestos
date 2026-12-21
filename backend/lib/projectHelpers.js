import { z } from 'zod';
import { round2 } from './pricing.js';

export const PROJECT_STATUSES = [
  'PLANIFICACION',
  'COMPRAS_ACOPIO',
  'EN_OBRA',
  'PUESTA_EN_MARCHA',
  'ENTREGADO',
  'EN_GARANTIA',
  'PAUSADO',
];

export const TASK_STATUSES = ['PENDIENTE', 'EN_PROGRESO', 'BLOQUEADA', 'COMPLETADA'];
export const TASK_PRIORITIES = ['BAJA', 'MEDIA', 'ALTA', 'URGENTE'];
export const MATERIAL_STATUSES = ['PENDIENTE', 'PEDIDO', 'EN_DEPOSITO', 'EN_OBRA', 'ENTREGADO'];
export const CURRENCIES = ['USD', 'ARS'];

export const DEFAULT_PHASES = [
  { name: '1. Ingeniería y Relevamiento', order: 1, isMilestone: false },
  { name: '2. Compras y Acopio', order: 2, isMilestone: false },
  { name: '3. Instalación y Cableado', order: 3, isMilestone: false },
  { name: '4. Configuración y Puesta en Marcha', order: 4, isMilestone: false },
  { name: '5. Entrega y Cierre', order: 5, isMilestone: true },
];

export const GANTT_TEMPLATES = {
  CCTV_ESTANDAR: {
    label: 'Instalación CCTV Estándar',
    phases: [
      {
        name: '1. Relevamiento y Planificación',
        isMilestone: false,
        tasks: [
          {
            title: 'Relevamiento en obra y plano de cámaras',
            offsetDays: 0,
            durationDays: 2,
            estimatedHours: 6,
          },
          {
            title: 'Definición de racks, NVR y canalizaciones',
            offsetDays: 2,
            durationDays: 1,
            estimatedHours: 4,
            dependsOnPrev: true,
          },
        ],
      },
      {
        name: '2. Canalización y Cableado',
        isMilestone: false,
        tasks: [
          {
            title: 'Tendido de cañería y bandejas',
            offsetDays: 3,
            durationDays: 3,
            estimatedHours: 16,
            dependsOnPrev: true,
          },
          {
            title: 'Tendido UTP / Fibra óptica y etiquetado',
            offsetDays: 6,
            durationDays: 3,
            estimatedHours: 16,
            dependsOnPrev: true,
          },
        ],
      },
      {
        name: '3. Montaje y Configuración',
        isMilestone: false,
        tasks: [
          {
            title: 'Montaje de cámaras, fuentes y rack',
            offsetDays: 9,
            durationDays: 2,
            estimatedHours: 12,
            dependsOnPrev: true,
          },
          {
            title: 'Configuración NVR, red y acceso remoto',
            offsetDays: 11,
            durationDays: 2,
            estimatedHours: 8,
            dependsOnPrev: true,
          },
        ],
      },
      {
        name: '4. Entrega y Capacitación',
        isMilestone: true,
        tasks: [
          {
            title: 'Pruebas finales, capacitación y acta de entrega',
            offsetDays: 13,
            durationDays: 1,
            estimatedHours: 4,
            dependsOnPrev: true,
          },
        ],
      },
    ],
  },
  CONTROL_ACCESOS: {
    label: 'Control de Accesos',
    phases: [
      {
        name: '1. Ingeniería y Puertas',
        isMilestone: false,
        tasks: [
          {
            title: 'Relevamiento de aberturas y cerraduras',
            offsetDays: 0,
            durationDays: 2,
            estimatedHours: 6,
          },
          {
            title: 'Replanteo de lectoras, pulsadores y fuentes',
            offsetDays: 2,
            durationDays: 1,
            estimatedHours: 4,
            dependsOnPrev: true,
          },
        ],
      },
      {
        name: '2. Cableado e Instalación Física',
        isMilestone: false,
        tasks: [
          {
            title: 'Cableado de datos y alimentación 12V',
            offsetDays: 3,
            durationDays: 3,
            estimatedHours: 16,
            dependsOnPrev: true,
          },
          {
            title: 'Montaje de electroimanes, pestillos y lectoras',
            offsetDays: 6,
            durationDays: 3,
            estimatedHours: 16,
            dependsOnPrev: true,
          },
        ],
      },
      {
        name: '3. Software y Puesta en Marcha',
        isMilestone: true,
        tasks: [
          {
            title: 'Alta de usuarios, horarios y pruebas de apertura',
            offsetDays: 9,
            durationDays: 2,
            estimatedHours: 8,
            dependsOnPrev: true,
          },
        ],
      },
    ],
  },
  DOMOTICA: {
    label: 'Proyecto de Domótica',
    phases: [
      {
        name: '1. Diseño y Tableros',
        isMilestone: false,
        tasks: [
          {
            title: 'Relevamiento de circuitos y escenas',
            offsetDays: 0,
            durationDays: 3,
            estimatedHours: 8,
          },
          {
            title: 'Armado y testeo de tablero domótico',
            offsetDays: 3,
            durationDays: 3,
            estimatedHours: 16,
            dependsOnPrev: true,
          },
        ],
      },
      {
        name: '2. Instalación en Obra',
        isMilestone: false,
        tasks: [
          {
            title: 'Cableado de actuadores, teclas y sensores',
            offsetDays: 6,
            durationDays: 4,
            estimatedHours: 24,
            dependsOnPrev: true,
          },
          {
            title: 'Montaje de tableros y equipos Wi-Fi/Zigbee',
            offsetDays: 10,
            durationDays: 2,
            estimatedHours: 12,
            dependsOnPrev: true,
          },
        ],
      },
      {
        name: '3. Programación y Escenas',
        isMilestone: true,
        tasks: [
          {
            title: 'Programación de escenas, app móvil y entrega',
            offsetDays: 12,
            durationDays: 3,
            estimatedHours: 12,
            dependsOnPrev: true,
          },
        ],
      },
    ],
  },
};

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

export async function generateNextProjectCode(tx) {
  const year = new Date().getFullYear();
  const prefix = `PRY-${year}-`;
  const last = await tx.project.findFirst({
    where: { code: { startsWith: prefix } },
    orderBy: { code: 'desc' },
    select: { code: true },
  });
  let nextNum = 1;
  if (last?.code) {
    const numPart = parseInt(last.code.replace(prefix, ''), 10);
    if (!Number.isNaN(numPart)) nextNum = numPart + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

export function estimateHoursFromServiceItem(item) {
  const qty = Number(item.cantidad || 1);
  const unit = String(item.unidad || '').toLowerCase();
  if (unit.includes('media')) return qty * 4;
  if (unit.includes('jornada')) return qty * 8;
  if (unit.includes('hora')) return qty;
  return qty * 4;
}

export function computeProjectMetrics(project) {
  const tasks = project.tasks || [];
  const materials = project.materials || [];
  const tasksTotal = tasks.length;
  const tasksCompleted = tasks.filter((t) => t.status === 'COMPLETADA').length;
  const progressPct =
    tasksTotal > 0
      ? Math.round(tasks.reduce((acc, t) => acc + (t.progressPct ?? 0), 0) / tasksTotal)
      : 0;
  const loggedHours = round2(tasks.reduce((acc, t) => acc + Number(t.loggedHours || 0), 0));
  const materialsTotal = materials.length;
  const materialsReady = materials.filter(
    (m) => m.status === 'EN_OBRA' || m.status === 'ENTREGADO',
  ).length;

  return {
    tasksTotal,
    tasksCompleted,
    progressPct,
    loggedHours,
    materialsTotal,
    materialsReady,
  };
}

export function projectScopeForUser(user) {
  if (user.role === 'ADMIN') return { deletedAt: null };
  return {
    deletedAt: null,
    OR: [
      { pmId: user.id },
      { tasks: { some: { assigneeId: user.id } } },
      { commissions: { some: { userId: user.id } } },
    ],
  };
}

export function canAccessProject(project, user) {
  if (user.role === 'ADMIN') return true;
  if (project.pmId === user.id) return true;
  if ((project.tasks || []).some((t) => t.assigneeId === user.id)) return true;
  return (project.commissions || []).some((c) => c.userId === user.id);
}
