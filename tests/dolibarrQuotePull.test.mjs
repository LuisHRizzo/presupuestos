import { describe, expect, it } from 'vitest';
import {
  mapDolibarrProposalLine,
  mapDolibarrProposalStatus,
} from '../backend/services/dolibarr/quotePull.js';

describe('Dolibarr quote pull mappers', () => {
  it('maps Dolibarr proposal status codes to QuoteStatus', () => {
    expect(mapDolibarrProposalStatus({ statut: 0 })).toBe('DRAFT');
    expect(mapDolibarrProposalStatus({ statut: 1 })).toBe('SENT');
    expect(mapDolibarrProposalStatus({ statut: 2 })).toBe('APPROVED');
    expect(mapDolibarrProposalStatus({ statut: 4 })).toBe('APPROVED');
    expect(mapDolibarrProposalStatus({ statut: 3 })).toBe('REJECTED');
  });

  it('maps product, service, and HTML-formatted extra lines cleanly', () => {
    const productByDolibarrId = new Map([
      [10, { id: 1, codigo: 'CAM-01', unidad: 'u', costoBaseUsd: 80 }],
    ]);
    const serviceByDolibarrId = new Map([
      [20, { id: 2, codigo: 'INST-01', unidad: 'h', costoBaseUsd: 25 }],
    ]);

    const prodLine = mapDolibarrProposalLine(
      {
        fk_product: 10,
        desc: '<p>Cámara IP&nbsp;4MP</p>',
        subprice: 120,
        qty: 2,
        tva_tx: 21,
        remise_percent: 10,
      },
      0,
      { currency: 'USD', exchangeRate: 1, productByDolibarrId, serviceByDolibarrId },
    );

    expect(prodLine.itemType).toBe('PRODUCT');
    expect(prodLine.productId).toBe(1);
    expect(prodLine.codigo).toBe('CAM-01');
    expect(prodLine.descripcion).toBe('Cámara IP 4MP');
    expect(prodLine.subtotal).toBe(216);
    expect(prodLine.ivaAmount).toBe(45.36);
    expect(prodLine.totalLinea).toBe(261.36);

    const svcLine = mapDolibarrProposalLine(
      {
        fk_product: 20,
        libelle: 'Instalación',
        multicurrency_subprice: 60000,
        qty: 1,
        tva_tx: 21,
        multicurrency_total_ht: 60000,
        multicurrency_total_tva: 12600,
        multicurrency_total_ttc: 72600,
      },
      1,
      { currency: 'ARS', exchangeRate: 1200, productByDolibarrId, serviceByDolibarrId },
    );

    expect(svcLine.itemType).toBe('SERVICE');
    expect(svcLine.serviceId).toBe(2);
    expect(svcLine.precioUnitario).toBe(60000);
    expect(svcLine.precioReferenciaUsd).toBe(50);
    expect(svcLine.totalLinea).toBe(72600);
  });
});
