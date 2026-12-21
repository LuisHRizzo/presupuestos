import { describe, expect, it } from 'vitest';
import {
  calcCommissionAmount,
  calcLinePricing,
  calcQuoteCommissionBase,
  calcReferencePriceUsd,
  canViewRealCosts,
  sanitizeProductForRole,
} from '../backend/lib/pricing.js';

describe('pricing helpers', () => {
  it('calculates reference price with markup', () => {
    expect(calcReferencePriceUsd(1000, 30)).toBe(1300);
    expect(calcReferencePriceUsd(1000, 0)).toBe(1000);
  });

  it('calculates line pricing in USD and ARS', () => {
    const usd = calcLinePricing({
      costoBaseUsd: 100,
      referenceMarkupPct: 20,
      sellerMarkupPct: 10,
      currency: 'USD',
      ivaPct: 21,
      cantidad: 2,
      descuentoPct: 0,
    });
    expect(usd.precioReferenciaUsd).toBe(120);
    expect(usd.precioUnitario).toBe(132);
    expect(usd.subtotal).toBe(264);

    const ars = calcLinePricing({
      costoBaseUsd: 100,
      referenceMarkupPct: 20,
      sellerMarkupPct: 0,
      currency: 'ARS',
      exchangeRate: 1200,
      ivaPct: 21,
      cantidad: 1,
    });
    expect(ars.precioUnitario).toBe(144000);
  });

  it('calculates quote commission base on total reference value before Iotek markup', () => {
    const quoteUsd = {
      currency: 'USD',
      exchangeRate: 1,
      items: [
        { costoBaseUsd: 100, precioReferenciaUsd: 130, cantidad: 2 },
        { costoBaseUsd: 50, precioReferenciaUsd: 60, cantidad: 1 },
      ],
    };
    const resUsd = calcQuoteCommissionBase(quoteUsd);
    expect(resUsd.totalCost).toBe(250);
    expect(resUsd.totalBeforeIotekMarkup).toBe(320);
    expect(resUsd.extraBaseAmount).toBe(320);

    const quoteArs = { ...quoteUsd, currency: 'ARS', exchangeRate: 1200 };
    const resArs = calcQuoteCommissionBase(quoteArs);
    expect(resArs.extraBaseAmount).toBe(384000);
  });

  it('calculates commission amount safely', () => {
    expect(calcCommissionAmount(1000, 0)).toBe(0);
    expect(calcCommissionAmount(1000, 5.5)).toBe(55);
    expect(calcCommissionAmount(-100, 10)).toBe(0);
  });

  it('hides real costs from INSTALADOR', () => {
    expect(canViewRealCosts('ADMIN')).toBe(true);
    expect(canViewRealCosts('PM')).toBe(true);
    expect(canViewRealCosts('INSTALADOR')).toBe(false);

    const sample = {
      id: 1,
      codigo: 'CAM-1',
      descripcion: 'Camara',
      marca: 'Hikvision',
      categoria: 'CCTV',
      proveedor: 'X',
      iva: 21,
      stockTotal: 5,
      activo: true,
      costoBaseUsd: 80,
      precioGremio: 95,
      precioPmp: 100,
    };
    const forInstaller = sanitizeProductForRole(sample, 'INSTALADOR', 25);
    expect(forInstaller.precioReferenciaUsd).toBe(100);
    expect(forInstaller.costoBaseUsd).toBeUndefined();

    const forAdmin = sanitizeProductForRole(sample, 'ADMIN', 25);
    expect(forAdmin.costoBaseUsd).toBe(80);
  });
});
