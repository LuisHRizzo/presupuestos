import { describe, expect, it, vi } from 'vitest';
import {
  ensureDolibarrInvoiceValidated,
  syncDolibarrInvoicePaymentStatus,
} from '../backend/services/dolibarr/documents.js';
import { mapDolibarrInvoiceStatus } from '../backend/services/dolibarr/invoicePull.js';

describe('ensureDolibarrInvoiceValidated', () => {
  it('validates draft EMITIDA invoice and refreshes ref', async () => {
    const requestFn = vi
      .fn()
      .mockResolvedValueOnce({ id: 10, ref: 'PROV10', statut: '0' }) // /validate response
      .mockResolvedValueOnce({ id: 10, ref: 'FA2612-0010', statut: '1' }); // refreshed GET

    const res = await ensureDolibarrInvoiceValidated({
      endpoint: '/invoices/10',
      dolibarrDoc: { id: 10, ref: '(PROV10)', statut: '0' },
      invoiceStatus: 'PENDIENTE',
      requestFn,
    });

    expect(requestFn).toHaveBeenNthCalledWith(1, '/invoices/10/validate', {
      method: 'POST',
      body: { notrigger: 0 },
    });
    expect(requestFn).toHaveBeenNthCalledWith(2, '/invoices/10');
    expect(res.validated).toBe(true);
    expect(res.dolibarrDoc.ref).toBe('FA2612-0010');
  });

  it('validates draft RECIBIDA supplier invoice and refreshes ref', async () => {
    const requestFn = vi
      .fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ id: 20, ref: 'SI2612-0020', status: 1 });

    const res = await ensureDolibarrInvoiceValidated({
      endpoint: '/supplierinvoices/20',
      dolibarrDoc: { id: 20, ref: '(PROV20)', status: 0 },
      invoiceStatus: 'PENDIENTE',
      requestFn,
    });

    expect(requestFn).toHaveBeenNthCalledWith(1, '/supplierinvoices/20/validate', {
      method: 'POST',
      body: { notrigger: 0 },
    });
    expect(requestFn).toHaveBeenNthCalledWith(2, '/supplierinvoices/20');
    expect(res.validated).toBe(true);
    expect(res.dolibarrDoc.ref).toBe('SI2612-0020');
  });

  it('skips validation if invoice is already validated', async () => {
    const requestFn = vi.fn();
    const res = await ensureDolibarrInvoiceValidated({
      endpoint: '/invoices/10',
      dolibarrDoc: { id: 10, ref: 'FA2612-0010', statut: '1' },
      invoiceStatus: 'PAGADA',
      requestFn,
    });

    expect(requestFn).not.toHaveBeenCalled();
    expect(res.validated).toBe(false);
    expect(res.dolibarrDoc.ref).toBe('FA2612-0010');
  });

  it('skips validation if local invoice status is ANULADA', async () => {
    const requestFn = vi.fn();
    const res = await ensureDolibarrInvoiceValidated({
      endpoint: '/supplierinvoices/20',
      dolibarrDoc: { id: 20, ref: '(PROV20)', statut: '0' },
      invoiceStatus: 'ANULADA',
      requestFn,
    });

    expect(requestFn).not.toHaveBeenCalled();
    expect(res.validated).toBe(false);
  });
});

describe('syncDolibarrInvoicePaymentStatus', () => {
  it('marks validated EMITIDA invoice as paid via /settopaid', async () => {
    const requestFn = vi.fn().mockResolvedValueOnce({});
    const res = await syncDolibarrInvoicePaymentStatus({
      endpoint: '/invoices/10',
      dolibarrDoc: { id: 10, statut: '1', paye: '0' },
      invoiceStatus: 'PAGADA',
      paymentNotes: 'Transferencia Galicia',
      requestFn,
    });

    expect(requestFn).toHaveBeenCalledWith('/invoices/10/settopaid', {
      method: 'POST',
      body: { close_code: '', close_note: 'Transferencia Galicia' },
    });
    expect(res).toEqual({ paymentSynced: true, action: 'settopaid' });
  });

  it('marks validated RECIBIDA invoice as paid via /supplierinvoices/:id/payments always using Galicia ARS', async () => {
    const requestFn = vi
      .fn()
      .mockResolvedValueOnce([
        { id: '1', ref: 'wise', label: 'Wise US inc.', currency_code: 'USD', status: '0' },
        { id: '2', ref: 'Galicia', label: 'Galicia IOTEK', currency_code: 'ARS', status: '0' },
      ])
      .mockResolvedValueOnce([
        { id: '4', code: 'LIQ', label: 'Cash' },
        { id: '2', code: 'VIR', label: 'Credit Transfer' },
      ])
      .mockResolvedValueOnce(101);

    const paidAt = new Date('2026-12-17T00:00:00.000Z');
    const res = await syncDolibarrInvoicePaymentStatus({
      endpoint: '/supplierinvoices/20',
      dolibarrDoc: { id: 20, statut: '1', paye: '0' },
      invoiceStatus: 'PAGADA',
      paymentNotes: 'Transferencia Galicia',
      paidAt,
      currency: 'USD',
      requestFn,
    });

    expect(requestFn).toHaveBeenNthCalledWith(1, '/bankaccounts');
    expect(requestFn).toHaveBeenNthCalledWith(2, '/setup/dictionary/payment_types');
    expect(requestFn).toHaveBeenNthCalledWith(3, '/supplierinvoices/20/payments', {
      method: 'POST',
      body: {
        datepaye: Math.floor(paidAt.getTime() / 1000),
        payment_mode_id: 2,
        closepaidinvoices: 'yes',
        accountid: 2,
        num_payment: '',
        comment: 'Transferencia Galicia',
      },
    });
    expect(res).toEqual({ paymentSynced: true, action: 'supplier_payment' });
  });

  it('does not call /settounpaid on paid RECIBIDA supplier invoice', async () => {
    const requestFn = vi.fn();
    const res = await syncDolibarrInvoicePaymentStatus({
      endpoint: '/supplierinvoices/20',
      dolibarrDoc: { id: 20, statut: '2', paye: '1' },
      invoiceStatus: 'PENDIENTE',
      requestFn,
    });

    expect(requestFn).not.toHaveBeenCalled();
    expect(res).toEqual({ paymentSynced: false, action: null });
  });

  it('reverts paid invoice to unpaid via /settounpaid when local status is not PAGADA', async () => {
    const requestFn = vi.fn().mockResolvedValueOnce({});
    const res = await syncDolibarrInvoicePaymentStatus({
      endpoint: '/invoices/10',
      dolibarrDoc: { id: 10, statut: '2', paye: '1' },
      invoiceStatus: 'PENDIENTE',
      requestFn,
    });

    expect(requestFn).toHaveBeenCalledWith('/invoices/10/settounpaid', {
      method: 'POST',
      body: {},
    });
    expect(res).toEqual({ paymentSynced: true, action: 'settounpaid' });
  });

  it('does not call /settopaid when remote invoice is still Draft', async () => {
    const requestFn = vi.fn();
    const res = await syncDolibarrInvoicePaymentStatus({
      endpoint: '/invoices/10',
      dolibarrDoc: { id: 10, statut: '0', paye: '0' },
      invoiceStatus: 'PAGADA',
      requestFn,
    });

    expect(requestFn).not.toHaveBeenCalled();
    expect(res).toEqual({ paymentSynced: false, action: null });
  });

  it('is idempotent when remote invoice is already paid and local status is PAGADA', async () => {
    const requestFn = vi.fn();
    const res = await syncDolibarrInvoicePaymentStatus({
      endpoint: '/invoices/10',
      dolibarrDoc: { id: 10, statut: '2', paye: '1' },
      invoiceStatus: 'PAGADA',
      requestFn,
    });

    expect(requestFn).not.toHaveBeenCalled();
    expect(res).toEqual({ paymentSynced: false, action: null });
  });
});

describe('mapDolibarrInvoiceStatus', () => {
  it('maps Dolibarr remote status flags to local InvoiceStatus', () => {
    expect(mapDolibarrInvoiceStatus({ statut: '3', paye: '0' })).toBe('ANULADA');
    expect(mapDolibarrInvoiceStatus({ statut: '2', paye: '1' })).toBe('PAGADA');
    expect(mapDolibarrInvoiceStatus({ statut: '1', paye: '1' })).toBe('PAGADA');
    expect(mapDolibarrInvoiceStatus({ statut: '1', paye: '0' })).toBe('PENDIENTE');
    expect(mapDolibarrInvoiceStatus({ statut: '0', paye: '0' })).toBe('PENDIENTE');
  });
});
