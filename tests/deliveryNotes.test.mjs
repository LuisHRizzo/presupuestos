import { describe, expect, it } from 'vitest';
import {
  aggregateDeliveredByMaterial,
  buildDeliveryNoteItemsPayload,
  resolveNextMaterialStatus,
} from '../backend/lib/deliveryNoteHelpers.js';
import { pushDeliveryNoteAttachmentToDolibarr } from '../backend/services/dolibarr/documents.js';

describe('aggregateDeliveredByMaterial', () => {
  it('sums delivered quantities excluding ANULADO notes', () => {
    const notes = [
      {
        status: 'EMITIDO',
        items: [
          { projectMaterialId: 10, quantityDelivered: 2 },
          { projectMaterialId: 11, quantityDelivered: 1 },
        ],
      },
      {
        status: 'FIRMADO',
        items: [{ projectMaterialId: 10, quantityDelivered: 3 }],
      },
      {
        status: 'ANULADO',
        items: [{ projectMaterialId: 10, quantityDelivered: 5 }],
      },
    ];

    expect(aggregateDeliveredByMaterial(notes)).toEqual({ 10: 5, 11: 1 });
  });
});

describe('buildDeliveryNoteItemsPayload', () => {
  const projectMaterials = [
    { id: 10, codigo: 'CAM-1', descripcion: 'Cámara IP', cantidad: 8, unidad: 'u' },
    { id: 11, codigo: 'NVR-1', descripcion: 'NVR 8ch', cantidad: 1, unidad: 'u' },
  ];

  it('builds partial delivery items with accurate pending balance', () => {
    const built = buildDeliveryNoteItemsPayload({
      requestedItems: [
        { projectMaterialId: 10, quantityDelivered: 3, serialNumbers: 'SN1, SN2, SN3' },
      ],
      projectMaterials,
      deliveredByMaterialId: { 10: 2 },
    });

    expect(built).toEqual([
      {
        projectMaterialId: 10,
        codigo: 'CAM-1',
        descripcion: 'Cámara IP',
        unidad: 'u',
        quantityOrdered: 8,
        quantityDelivered: 3,
        quantityPendingAfter: 3,
        serialNumbers: 'SN1, SN2, SN3',
      },
    ]);
  });

  it('throws if requested quantity exceeds remaining pending balance', () => {
    expect(() =>
      buildDeliveryNoteItemsPayload({
        requestedItems: [{ projectMaterialId: 10, quantityDelivered: 7 }],
        projectMaterials,
        deliveredByMaterialId: { 10: 2 },
      }),
    ).toThrow(/pendiente: 6/);
  });
});

describe('resolveNextMaterialStatus', () => {
  it('marks ENTREGADO when delivered >= ordered and EN_OBRA on partial', () => {
    expect(resolveNextMaterialStatus('PENDIENTE', 5, 5)).toBe('ENTREGADO');
    expect(resolveNextMaterialStatus('EN_DEPOSITO', 5, 2)).toBe('EN_OBRA');
    expect(resolveNextMaterialStatus('ENTREGADO', 5, 0)).toBe('EN_DEPOSITO');
  });
});

describe('pushDeliveryNoteAttachmentToDolibarr', () => {
  it('returns synced: false when project has no dolibarrId or note has no signed attachment', async () => {
    const noProj = await pushDeliveryNoteAttachmentToDolibarr({
      id: 1,
      numero: 'REM-2026-0001',
      signedAttachmentPath: 'delivery-notes/1.pdf',
      project: { dolibarrId: null },
    });
    expect(noProj.synced).toBe(false);

    const noFile = await pushDeliveryNoteAttachmentToDolibarr({
      id: 1,
      numero: 'REM-2026-0001',
      signedAttachmentPath: null,
      project: { dolibarrId: 12 },
    });
    expect(noFile.synced).toBe(false);
  });
});
