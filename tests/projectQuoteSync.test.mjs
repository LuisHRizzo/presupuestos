import { describe, expect, it } from 'vitest';
import { buildMissingProjectMaterials } from '../backend/lib/projectQuoteSyncHelper.js';

describe('buildMissingProjectMaterials', () => {
  it('imports PRODUCT, EXTRA, and SERVICE items while skipping duplicates', () => {
    const effectiveItems = [
      {
        itemType: 'PRODUCT',
        productId: 10,
        codigo: 'CAM-01',
        descripcion: 'Cámara IP',
        cantidad: 4,
        unidad: 'u',
      },
      {
        itemType: 'EXTRA',
        productId: null,
        codigo: 'EXT-01',
        descripcion: 'Gabinete exterior',
        cantidad: 2,
        unidad: 'u',
      },
      {
        itemType: 'SERVICE',
        productId: null,
        codigo: 'SRV-01',
        descripcion: 'Jornada de instalación',
        cantidad: 3,
        unidad: 'jornada',
      },
    ];

    const existingMaterials = [
      {
        id: 1,
        productId: 10,
        codigo: 'CAM-01',
        descripcion: 'Cámara IP',
      },
    ];

    const productProviderMap = new Map([[10, 'HIKVISION']]);
    const supplierMap = new Map([['HIKVISION', 5]]);

    const result = buildMissingProjectMaterials(
      effectiveItems,
      existingMaterials,
      productProviderMap,
      supplierMap,
    );

    expect(result).toHaveLength(2);
    expect(result.map((m) => m.codigo)).toEqual(['EXT-01', 'SRV-01']);
    expect(result[1].unidad).toBe('jornada');
  });

  it('resolves supplierId for new PRODUCT items and avoids EXTRA/SERVICE duplicates by code+desc', () => {
    const effectiveItems = [
      {
        itemType: 'PRODUCT',
        productId: 20,
        codigo: 'NVR-01',
        descripcion: 'NVR 16 canales',
        cantidad: 1,
        unidad: 'u',
      },
      {
        itemType: 'SERVICE',
        productId: null,
        codigo: 'SRV-01',
        descripcion: 'Configuración remota',
        cantidad: 1,
        unidad: 'servicio',
      },
    ];

    const existingMaterials = [
      {
        id: 2,
        productId: null,
        codigo: 'srv-01',
        descripcion: ' configuración remota ',
      },
    ];

    const result = buildMissingProjectMaterials(
      effectiveItems,
      existingMaterials,
      new Map([[20, 'BIGDIPPER']]),
      new Map([['BIGDIPPER', 9]]),
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      productId: 20,
      codigo: 'NVR-01',
      supplierId: 9,
      status: 'PENDIENTE',
    });
  });
});
