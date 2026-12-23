import { useCallback, useEffect, useState } from 'react';
import { Download, Plus, Receipt, Repeat, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { FinanceEntryWizardModal } from './wizards/FinanceEntryWizardModal';
import { SecurityConfirmModal } from './SecurityConfirmModal';
import { FinanceSummaryPanel } from './projectFinance/FinanceSummaryPanel';
import { FinanceInvoicesSection } from './projectFinance/FinanceInvoicesSection';
import { FinanceExpensesSection } from './projectFinance/FinanceExpensesSection';
import { FinanceSubscriptionsSection } from './projectFinance/FinanceSubscriptionsSection';
import { FinanceInvoiceModal } from './projectFinance/FinanceInvoiceModal';
import { FinancePayInvoiceModal } from './projectFinance/FinancePayInvoiceModal';
import {
  FinanceBillPeriodModal,
  FinanceNewSubscriptionModal,
} from './projectFinance/FinanceSubscriptionModals';
import type {
  Currency,
  InvoiceDirection,
  ProjectFinanceResponse,
  ProjectInvoice,
  SubscriptionPeriod,
  Supplier,
} from '../types';

interface Props {
  projectId: number;
  suppliers: Supplier[];
  onRatesUpdated?: () => void;
}

export function ProjectFinanceTab({ projectId, suppliers, onRatesUpdated }: Props) {
  const [data, setData] = useState<ProjectFinanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [displayCurrency, setDisplayCurrency] = useState<Currency>('ARS');
  const [subTab, setSubTab] = useState<'invoices' | 'expenses' | 'subscriptions'>('invoices');
  const [dirFilter, setDirFilter] = useState<'' | InvoiceDirection>('');

  const [showInvModal, setShowInvModal] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<ProjectInvoice | null>(null);
  const [pullingInvoices, setPullingInvoices] = useState(false);
  const [showEntryWizard, setShowEntryWizard] = useState(false);
  const [payModalInvoice, setPayModalInvoice] = useState<ProjectInvoice | null>(null);
  const [showSubModal, setShowSubModal] = useState(false);
  const [billPeriod, setBillPeriod] = useState<{
    period: SubscriptionPeriod;
    currency: Currency;
  } | null>(null);

  const [deleteInvTarget, setDeleteInvTarget] = useState<ProjectInvoice | null>(null);
  const [deletingInv, setDeletingInv] = useState(false);
  const [deleteInvError, setDeleteInvError] = useState('');

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<ProjectFinanceResponse>(`/api/projects/${projectId}/finance`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando contabilidad');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  const confirmDeleteInvoice = async ({
    currentPassword,
    justification,
  }: {
    currentPassword: string;
    justification: string;
  }) => {
    if (!deleteInvTarget) return;
    setDeletingInv(true);
    setDeleteInvError('');
    try {
      await api.delete(`/api/invoices/${deleteInvTarget.id}`, { currentPassword, justification });
      setDeleteInvTarget(null);
      await loadFinance();
    } catch (err) {
      setDeleteInvError(err instanceof Error ? err.message : 'Error eliminando factura');
    } finally {
      setDeletingInv(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Cargando análisis contable...
      </div>
    );
  }

  if (!data) return null;

  const filteredInvoices = dirFilter
    ? data.invoices.filter((i) => i.direction === dirFilter)
    : data.invoices;

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <FinanceSummaryPanel
        projectId={projectId}
        data={data}
        displayCurrency={displayCurrency}
        onChangeCurrency={setDisplayCurrency}
        onReload={loadFinance}
        onRatesUpdated={onRatesUpdated}
        onError={setError}
        onOpenEntryWizard={() => setShowEntryWizard(true)}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('invoices')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              subTab === 'invoices'
                ? 'bg-[#112240] text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Receipt className="h-3.5 w-3.5" />
            Facturas ({data.invoices.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              subTab === 'expenses'
                ? 'bg-[#112240] text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Wallet className="h-3.5 w-3.5" />
            Gastos sin Factura ({data.expenses.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('subscriptions')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              subTab === 'subscriptions'
                ? 'bg-[#112240] text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
            Abonos & Prorrateo ({data.subscriptions.length})
          </button>
        </div>

        {subTab === 'invoices' && (
          <div className="flex items-center gap-2">
            <select
              value={dirFilter}
              onChange={(e) => setDirFilter(e.target.value as '' | InvoiceDirection)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">Emitidas + Recibidas</option>
              <option value="EMITIDA">Solo Emitidas (Ventas)</option>
              <option value="RECIBIDA">Solo Recibidas (Compras)</option>
            </select>
            <button
              type="button"
              disabled={pullingInvoices}
              onClick={async () => {
                setPullingInvoices(true);
                setError('');
                try {
                  await api.post('/api/dolibarr/invoices/sync-pull', { projectId });
                  await loadFinance();
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : 'Error trayendo facturas desde Dolibarr',
                  );
                } finally {
                  setPullingInvoices(false);
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0C3A5E] hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-[#29A8DC]" />
              {pullingInvoices ? 'Trayendo...' : 'Traer de Dolibarr'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingInvoice(null);
                setShowInvModal(true);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
            >
              <Plus className="h-3.5 w-3.5" />
              Cargar Factura
            </button>
          </div>
        )}

        {subTab === 'subscriptions' && (
          <button
            type="button"
            onClick={() => setShowSubModal(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo Abono
          </button>
        )}
      </div>

      {subTab === 'invoices' && (
        <FinanceInvoicesSection
          invoices={filteredInvoices}
          clientName={data.project.client.nombre}
          onEditInvoice={(inv) => {
            setEditingInvoice(inv);
            setShowInvModal(true);
          }}
          onOpenPayModal={setPayModalInvoice}
          onRequestDelete={(inv) => {
            setDeleteInvError('');
            setDeleteInvTarget(inv);
          }}
          onReload={loadFinance}
          onError={setError}
        />
      )}

      {subTab === 'expenses' && (
        <FinanceExpensesSection
          projectId={projectId}
          expenses={data.expenses}
          suppliers={suppliers}
          defaultUsdRate={data.defaultUsdRate}
          onReload={loadFinance}
          onError={setError}
        />
      )}

      {subTab === 'subscriptions' && (
        <FinanceSubscriptionsSection
          subscriptions={data.subscriptions}
          onOpenBillPeriod={(sub, period) => setBillPeriod({ period, currency: sub.currency })}
          onReload={loadFinance}
          onError={setError}
        />
      )}

      <FinanceInvoiceModal
        open={showInvModal}
        projectId={projectId}
        suppliers={suppliers}
        defaultUsdRate={data.defaultUsdRate}
        invoice={editingInvoice}
        onClose={() => {
          setShowInvModal(false);
          setEditingInvoice(null);
        }}
        onSaved={loadFinance}
        onError={setError}
      />

      <FinancePayInvoiceModal
        invoice={payModalInvoice}
        onClose={() => setPayModalInvoice(null)}
        onSaved={loadFinance}
        onError={setError}
      />

      <FinanceNewSubscriptionModal
        open={showSubModal}
        projectId={projectId}
        onClose={() => setShowSubModal(false)}
        onSaved={loadFinance}
        onError={setError}
      />

      <FinanceBillPeriodModal
        billPeriod={billPeriod}
        defaultUsdRate={data.defaultUsdRate}
        onClose={() => setBillPeriod(null)}
        onSaved={loadFinance}
        onError={setError}
      />

      <FinanceEntryWizardModal
        open={showEntryWizard}
        onClose={() => setShowEntryWizard(false)}
        onSaved={loadFinance}
        fixedProjectId={projectId}
        defaultUsdRate={data.defaultUsdRate}
      />

      <SecurityConfirmModal
        open={Boolean(deleteInvTarget)}
        title={`Enviar Factura ${deleteInvTarget?.number || ''} a Papelera`}
        description="La factura dejará de computar en el resultado del proyecto y podrá ser restaurada solo por un Administrador."
        confirmLabel="Enviar a papelera"
        variant="danger"
        loading={deletingInv}
        error={deleteInvError}
        onCancel={() => setDeleteInvTarget(null)}
        onConfirm={confirmDeleteInvoice}
      />
    </div>
  );
}
