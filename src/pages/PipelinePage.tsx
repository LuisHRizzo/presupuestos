import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  FolderKanban,
  Kanban,
  List,
  MessageSquarePlus,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  ACTIVITY_TYPE_META,
  OPPORTUNITY_STAGES,
  OPPORTUNITY_STAGE_META,
  QUOTE_STATUS_META,
  formatDate,
  formatMoney,
} from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { LifecycleStepper } from '../components/LifecycleStepper';
import { NewDealWizardModal } from '../components/wizards/NewDealWizardModal';
import { LaunchProjectWizardModal } from '../components/wizards/LaunchProjectWizardModal';
import { PreventaSection } from '../components/PreventaSection';
import type {
  ActivityType,
  Client,
  Currency,
  Opportunity,
  OpportunityListResponse,
  OpportunityMetrics,
  OpportunityStage,
  PaginatedResponse,
  Role,
} from '../types';

interface PipelineOwner {
  id: number;
  nombre: string;
  email: string;
  role: Role;
}

const LOST_REASON_OPTIONS = [
  'Precio',
  'Plazo de entrega / obra',
  'Competencia',
  'Sin respuesta del cliente',
  'Proyecto cancelado / postergado',
  'Otro',
];

const SOURCE_OPTIONS = [
  'Cliente actual',
  'Referido',
  'Web / Formulario',
  'WhatsApp / Redes',
  'Licitación / Compulsa',
  'Otro',
];

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

function isOverdue(iso: string | null | undefined): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() < Date.now();
}

const EMPTY_METRICS: OpportunityMetrics = {
  openCount: 0,
  wonCount: 0,
  lostCount: 0,
  conversionRatePct: 0,
  openTotalUsd: 0,
  openTotalArs: 0,
  weightedUsd: 0,
  weightedArs: 0,
  overdueFollowUps: 0,
  expiringQuotes: 0,
};

export function PipelinePage() {
  const { isPrivileged } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showDealWizard, setShowDealWizard] = useState(false);
  const [showLaunchWizard, setShowLaunchWizard] = useState(false);

  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [metrics, setMetrics] = useState<OpportunityMetrics>(EMPTY_METRICS);
  const [clients, setClients] = useState<Client[]>([]);
  const [owners, setOwners] = useState<PipelineOwner[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');

  // Filtros
  const [q, setQ] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('');
  const [ownerFilter, setOwnerFilter] = useState<string>('');
  const [currencyFilter, setCurrencyFilter] = useState<string>('');
  const [clientFilter, setClientFilter] = useState<string>(() => searchParams.get('clientId') || '');

  // Drag & Drop
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverStage, setDragOverStage] = useState<OpportunityStage | null>(null);

  // Modal Nueva Oportunidad
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newClientId, setNewClientId] = useState<number | ''>('');
  const [newContactId, setNewContactId] = useState<number | ''>('');
  const [newOwnerId, setNewOwnerId] = useState<number | ''>('');
  const [newStage, setNewStage] = useState<OpportunityStage>('LEAD');
  const [newAmount, setNewAmount] = useState('0');
  const [newCurrency, setNewCurrency] = useState<Currency>('USD');
  const [newSource, setNewSource] = useState('');
  const [newExpectedClose, setNewExpectedClose] = useState('');
  const [newNextFollowUp, setNewNextFollowUp] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Modal de cierre (Ganada / Perdida) al mover etapa
  const [stagePrompt, setStagePrompt] = useState<{
    opp: Opportunity;
    targetStage: 'GANADA' | 'PERDIDA';
  } | null>(null);
  const [promptHasPO, setPromptHasPO] = useState(false);
  const [promptPONumber, setPromptPONumber] = useState('');
  const [promptPODate, setPromptPODate] = useState('');
  const [promptLostReason, setPromptLostReason] = useState('Precio');
  const [promptLostDetail, setPromptLostDetail] = useState('');
  const [savingStage, setSavingStage] = useState(false);

  // Drawer de detalle
  const [selectedOpp, setSelectedOpp] = useState<Opportunity | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [savingDetail, setSavingDetail] = useState(false);

  // Campos editables del drawer
  const [editTitle, setEditTitle] = useState('');
  const [editStage, setEditStage] = useState<OpportunityStage>('LEAD');
  const [editProbability, setEditProbability] = useState(10);
  const [editAmount, setEditAmount] = useState('0');
  const [editCurrency, setEditCurrency] = useState<Currency>('USD');
  const [editContactId, setEditContactId] = useState<number | ''>('');
  const [editOwnerId, setEditOwnerId] = useState<number | ''>('');
  const [editExpectedClose, setEditExpectedClose] = useState('');
  const [editNextFollowUp, setEditNextFollowUp] = useState('');
  const [editSource, setEditSource] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editLostReason, setEditLostReason] = useState('');
  const [editHasPO, setEditHasPO] = useState(false);
  const [editPONumber, setEditPONumber] = useState('');
  const [editPODate, setEditPODate] = useState('');

  // Nueva actividad en el drawer
  const [actType, setActType] = useState<ActivityType>('LLAMADA');
  const [actSummary, setActSummary] = useState('');
  const [actPending, setActPending] = useState(false);
  const [actDueAt, setActDueAt] = useState('');
  const [actNextFollowUp, setActNextFollowUp] = useState('');
  const [savingActivity, setSavingActivity] = useState(false);

  const loadAux = useCallback(async () => {
    try {
      const [clientsRes, ownersRes] = await Promise.all([
        api.get<PaginatedResponse<Client>>('/api/clients?pageSize=100'),
        isPrivileged ? api.get<PipelineOwner[]>('/api/opportunities/owners') : Promise.resolve([]),
      ]);
      setClients(clientsRes.items);
      setOwners(ownersRes);
    } catch {
      // No bloquear carga principal si falla auxiliar
    }
  }, [isPrivileged]);

  const loadOpportunities = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (stageFilter) params.set('stage', stageFilter);
      if (ownerFilter) params.set('ownerId', ownerFilter);
      if (currencyFilter) params.set('currency', currencyFilter);
      if (clientFilter) params.set('clientId', clientFilter);
      const qs = params.toString();
      const res = await api.get<OpportunityListResponse>(`/api/opportunities${qs ? `?${qs}` : ''}`);
      setOpportunities(res.items);
      setMetrics(res.metrics);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando embudo');
    } finally {
      setLoading(false);
    }
  }, [q, stageFilter, ownerFilter, currencyFilter, clientFilter]);

  useEffect(() => {
    loadAux();
  }, [loadAux]);

  useEffect(() => {
    loadOpportunities();
  }, [loadOpportunities]);

  const syncDrawerFields = (opp: Opportunity) => {
    setEditTitle(opp.title);
    setEditStage(opp.stage);
    setEditProbability(opp.probability);
    setEditAmount(String(opp.estimatedAmount ?? 0));
    setEditCurrency(opp.currency);
    setEditContactId(opp.contactId ?? '');
    setEditOwnerId(opp.ownerId);
    setEditExpectedClose(toDateInputValue(opp.expectedCloseDate));
    setEditNextFollowUp(toDateInputValue(opp.nextFollowUpAt));
    setEditSource(opp.source || '');
    setEditNotes(opp.notes || '');
    setEditLostReason(opp.lostReason || '');
    setEditHasPO(Boolean(opp.hasPurchaseOrder));
    setEditPONumber(opp.purchaseOrderNumber || '');
    setEditPODate(toDateInputValue(opp.purchaseOrderDate));
  };

  const openDetail = useCallback(async (id: number) => {
    setLoadingDetail(true);
    try {
      const opp = await api.get<Opportunity>(`/api/opportunities/${id}`);
      setSelectedOpp(opp);
      syncDrawerFields(opp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando detalle');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  // Abrir detalle automáticamente si viene ?open=<id>
  useEffect(() => {
    const openId = Number(searchParams.get('open'));
    if (openId && !Number.isNaN(openId)) {
      openDetail(openId);
    }
  }, [searchParams, openDetail]);

  const closeDetail = () => {
    setSelectedOpp(null);
    if (searchParams.has('open')) {
      const next = new URLSearchParams(searchParams);
      next.delete('open');
      setSearchParams(next, { replace: true });
    }
  };

  const groupedByStage = useMemo(() => {
    const map: Record<OpportunityStage, Opportunity[]> = {
      LEAD: [],
      RELEVAMIENTO: [],
      COTIZACION: [],
      NEGOCIACION: [],
      GANADA: [],
      PERDIDA: [],
    };
    for (const opp of opportunities) {
      map[opp.stage]?.push(opp);
    }
    return map;
  }, [opportunities]);

  const selectedNewClientContacts = useMemo(() => {
    if (!newClientId) return [];
    return clients.find((c) => c.id === newClientId)?.contacts || [];
  }, [clients, newClientId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientId) {
      setError('Seleccioná un cliente para crear la oportunidad.');
      return;
    }
    setCreating(true);
    setError('');
    try {
      const created = await api.post<Opportunity>('/api/opportunities', {
        title: newTitle.trim(),
        clientId: newClientId,
        contactId: newContactId || null,
        ownerId: isPrivileged && newOwnerId ? newOwnerId : undefined,
        stage: newStage,
        estimatedAmount: Number(newAmount) || 0,
        currency: newCurrency,
        source: newSource || null,
        expectedCloseDate: newExpectedClose || null,
        nextFollowUpAt: newNextFollowUp || null,
        notes: newNotes.trim() || null,
      });
      setShowCreateModal(false);
      setNewTitle('');
      setNewClientId('');
      setNewContactId('');
      setNewOwnerId('');
      setNewStage('LEAD');
      setNewAmount('0');
      setNewCurrency('USD');
      setNewSource('');
      setNewExpectedClose('');
      setNewNextFollowUp('');
      setNewNotes('');
      await loadOpportunities();
      openDetail(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando oportunidad');
    } finally {
      setCreating(false);
    }
  };

  const commitStageChange = async (
    opp: Opportunity,
    targetStage: OpportunityStage,
    extra: Record<string, unknown> = {},
  ) => {
    try {
      const updated = await api.patch<Opportunity>(`/api/opportunities/${opp.id}/stage`, {
        stage: targetStage,
        ...extra,
      });
      setOpportunities((prev) => prev.map((item) => (item.id === opp.id ? updated : item)));
      if (selectedOpp?.id === opp.id) {
        await openDetail(opp.id);
      }
      await loadOpportunities();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cambiando etapa');
    }
  };

  const requestStageChange = (opp: Opportunity, targetStage: OpportunityStage) => {
    if (opp.stage === targetStage) return;
    if (targetStage === 'GANADA') {
      setPromptHasPO(Boolean(opp.hasPurchaseOrder));
      setPromptPONumber(opp.purchaseOrderNumber || '');
      setPromptPODate(toDateInputValue(opp.purchaseOrderDate));
      setStagePrompt({ opp, targetStage: 'GANADA' });
      return;
    }
    if (targetStage === 'PERDIDA') {
      setPromptLostReason('Precio');
      setPromptLostDetail('');
      setStagePrompt({ opp, targetStage: 'PERDIDA' });
      return;
    }
    commitStageChange(opp, targetStage);
  };

  const handleConfirmStagePrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stagePrompt) return;
    setSavingStage(true);
    try {
      if (stagePrompt.targetStage === 'GANADA') {
        await commitStageChange(stagePrompt.opp, 'GANADA', {
          hasPurchaseOrder: promptHasPO,
          purchaseOrderNumber: promptHasPO ? promptPONumber.trim() || null : null,
          purchaseOrderDate: promptHasPO ? promptPODate || null : null,
        });
      } else {
        const finalReason =
          promptLostReason === 'Otro' && promptLostDetail.trim()
            ? promptLostDetail.trim()
            : promptLostDetail.trim()
              ? `${promptLostReason}: ${promptLostDetail.trim()}`
              : promptLostReason;
        await commitStageChange(stagePrompt.opp, 'PERDIDA', {
          lostReason: finalReason,
        });
      }
      setStagePrompt(null);
    } finally {
      setSavingStage(false);
    }
  };

  const handleSaveDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOpp) return;
    setSavingDetail(true);
    setError('');
    try {
      await api.patch<Opportunity>(`/api/opportunities/${selectedOpp.id}`, {
        title: editTitle.trim(),
        stage: editStage,
        probability: Number(editProbability),
        estimatedAmount: Number(editAmount) || 0,
        currency: editCurrency,
        contactId: editContactId || null,
        ...(isPrivileged && editOwnerId ? { ownerId: editOwnerId } : {}),
        expectedCloseDate: editExpectedClose || null,
        nextFollowUpAt: editNextFollowUp || null,
        source: editSource.trim() || null,
        notes: editNotes.trim() || null,
        lostReason: editStage === 'PERDIDA' ? editLostReason.trim() || null : null,
        hasPurchaseOrder: editHasPO,
        purchaseOrderNumber: editHasPO ? editPONumber.trim() || null : null,
        purchaseOrderDate: editHasPO ? editPODate || null : null,
      });
      await Promise.all([openDetail(selectedOpp.id), loadOpportunities()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando oportunidad');
    } finally {
      setSavingDetail(false);
    }
  };

  const handleDeleteOpportunity = async (opp: Opportunity) => {
    if (!confirm(`¿Eliminar la oportunidad "${opp.title}"? Esta acción no se puede deshacer.`)) {
      return;
    }
    try {
      await api.delete(`/api/opportunities/${opp.id}`);
      if (selectedOpp?.id === opp.id) {
        closeDetail();
      }
      await loadOpportunities();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando oportunidad');
    }
  };

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOpp || !actSummary.trim()) return;
    setSavingActivity(true);
    try {
      await api.post(`/api/opportunities/${selectedOpp.id}/activities`, {
        type: actType,
        summary: actSummary.trim(),
        completed: !actPending,
        dueAt: actPending && actDueAt ? actDueAt : null,
        nextFollowUpAt: actNextFollowUp || undefined,
      });
      setActSummary('');
      setActPending(false);
      setActDueAt('');
      setActNextFollowUp('');
      await Promise.all([openDetail(selectedOpp.id), loadOpportunities()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error registrando actividad');
    } finally {
      setSavingActivity(false);
    }
  };

  const handleToggleActivity = async (activityId: number, currentCompleted: boolean) => {
    if (!selectedOpp) return;
    try {
      await api.patch(`/api/activities/${activityId}`, { completed: !currentCompleted });
      await openDetail(selectedOpp.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando actividad');
    }
  };

  const handleDeleteActivity = async (activityId: number) => {
    if (!selectedOpp) return;
    try {
      await api.delete(`/api/activities/${activityId}`);
      await Promise.all([openDetail(selectedOpp.id), loadOpportunities()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando actividad');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#112240]">Embudo de Ventas (CRM)</h1>
          <p className="text-sm text-slate-500">
            Seguimiento comercial desde lead hasta orden de compra y cierre.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'kanban'
                  ? 'bg-[#112240] text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'list'
                  ? 'bg-[#112240] text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Lista
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowDealWizard(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#2295c4]"
          >
            <Plus className="h-4 w-4" />
            Nueva Oportunidad
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Embudo Abierto ({metrics.openCount})</span>
            <TrendingUp className="h-4 w-4 text-[#29A8DC]" />
          </div>
          <div className="mt-2 text-lg font-bold text-[#112240]">
            {formatMoney(metrics.openTotalUsd, 'USD')}
          </div>
          <div className="text-xs text-slate-500">
            ARS: {formatMoney(metrics.openTotalArs, 'ARS')}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Forecast Ponderado</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-lg font-bold text-emerald-700">
            {formatMoney(metrics.weightedUsd, 'USD')}
          </div>
          <div className="text-xs text-slate-500">
            ARS: {formatMoney(metrics.weightedArs, 'ARS')}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Tasa de Conversión</span>
            <UserCheck className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-lg font-bold text-[#112240]">
            {metrics.conversionRatePct}%
          </div>
          <div className="text-xs text-slate-500">
            {metrics.wonCount} ganadas · {metrics.lostCount} perdidas
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Alertas Comerciales</span>
            <AlertTriangle
              className={`h-4 w-4 ${
                metrics.overdueFollowUps + metrics.expiringQuotes > 0
                  ? 'text-amber-500'
                  : 'text-slate-400'
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-lg font-bold text-[#112240]">
              {metrics.overdueFollowUps}
            </span>
            <span className="text-xs text-slate-500">seguimientos vencidos</span>
          </div>
          <div className="text-xs text-slate-500">
            {metrics.expiringQuotes} presupuestos por vencer (7d)
          </div>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar oportunidad, cliente u orden de compra..."
            className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm focus:border-[#29A8DC] focus:outline-none"
          />
        </div>

        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-[#29A8DC] focus:outline-none"
        >
          <option value="">Todas las etapas</option>
          {OPPORTUNITY_STAGES.map((st) => (
            <option key={st} value={st}>
              {OPPORTUNITY_STAGE_META[st].label}
            </option>
          ))}
        </select>

        <select
          value={currencyFilter}
          onChange={(e) => setCurrencyFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-[#29A8DC] focus:outline-none"
        >
          <option value="">USD + ARS</option>
          <option value="USD">Solo USD</option>
          <option value="ARS">Solo ARS</option>
        </select>

        {isPrivileged && owners.length > 0 && (
          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-[#29A8DC] focus:outline-none"
          >
            <option value="">Todos los responsables</option>
            {owners.map((u) => (
              <option key={u.id} value={String(u.id)}>
                {u.nombre}
              </option>
            ))}
          </select>
        )}

        {clientFilter && (
          <button
            type="button"
            onClick={() => {
              setClientFilter('');
              const next = new URLSearchParams(searchParams);
              next.delete('clientId');
              setSearchParams(next, { replace: true });
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-700"
          >
            Cliente #{clientFilter}
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Contenido Principal */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Cargando embudo comercial...
        </div>
      ) : viewMode === 'kanban' ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {OPPORTUNITY_STAGES.map((stage) => {
            const meta = OPPORTUNITY_STAGE_META[stage];
            const items = groupedByStage[stage] || [];
            const isOver = dragOverStage === stage;

            return (
              <div
                key={stage}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStage(stage);
                }}
                onDragLeave={() => setDragOverStage(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverStage(null);
                  const id = Number(e.dataTransfer.getData('text/plain')) || draggingId;
                  setDraggingId(null);
                  if (!id) return;
                  const opp = opportunities.find((o) => o.id === id);
                  if (opp) requestStageChange(opp, stage);
                }}
                className={`flex min-w-[270px] flex-1 flex-col rounded-xl border border-slate-200 border-t-4 ${meta.columnBorderClass} bg-slate-50/70 transition ${
                  isOver ? 'ring-2 ring-[#29A8DC]' : ''
                }`}
              >
                <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2.5">
                  <div>
                    <div className="text-xs font-bold text-[#112240]">{meta.label}</div>
                    <div className="text-[11px] text-slate-400">{meta.defaultProbability}% prob.</div>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                    {items.length}
                  </span>
                </div>

                <div className="flex-1 space-y-2.5 p-2.5">
                  {items.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
                      Sin oportunidades
                    </div>
                  ) : (
                    items.map((opp) => {
                      const overdue =
                        opp.stage !== 'GANADA' &&
                        opp.stage !== 'PERDIDA' &&
                        isOverdue(opp.nextFollowUpAt);
                      return (
                        <div
                          key={opp.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggingId(opp.id);
                            e.dataTransfer.setData('text/plain', String(opp.id));
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOverStage(null);
                          }}
                          onClick={() => openDetail(opp.id)}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white p-3 shadow-xs transition hover:border-[#29A8DC] hover:shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[#112240] line-clamp-2">
                              {opp.title}
                            </h3>
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {opp.probability}%
                            </span>
                          </div>

                          <div className="mt-1 text-xs font-medium text-slate-600">
                            {opp.client.nombre}
                            {opp.contact ? ` · ${opp.contact.nombre}` : ''}
                          </div>

                          <div className="mt-2 flex items-center justify-between">
                            <span className="text-sm font-bold text-[#112240]">
                              {formatMoney(opp.estimatedAmount, opp.currency)}
                            </span>
                            <span className="text-[11px] text-slate-400">{opp.owner.nombre}</span>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {opp.nextFollowUpAt && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                  overdue
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                <Clock className="h-3 w-3" />
                                {formatDate(opp.nextFollowUpAt)}
                              </span>
                            )}

                            {(opp._count?.quotes ?? 0) > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-700">
                                <FileText className="h-3 w-3" />
                                {opp._count?.quotes} pres.
                              </span>
                            )}

                            {opp.stage === 'GANADA' && (
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                  opp.hasPurchaseOrder
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {opp.hasPurchaseOrder
                                  ? `OC ${opp.purchaseOrderNumber || 'Cargada'}`
                                  : 'Sin OC'}
                              </span>
                            )}
                          </div>

                          {/* Cambio rápido de etapa */}
                          <div
                            className="mt-2 border-t border-slate-100 pt-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <select
                              value={opp.stage}
                              onChange={(e) =>
                                requestStageChange(opp, e.target.value as OpportunityStage)
                              }
                              className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600 focus:border-[#29A8DC] focus:outline-none"
                            >
                              {OPPORTUNITY_STAGES.map((st) => (
                                <option key={st} value={st}>
                                  Mover a: {OPPORTUNITY_STAGE_META[st].shortLabel}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Oportunidad</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Etapa</th>
                  <th className="px-4 py-3">Monto Est.</th>
                  <th className="px-4 py-3">Próx. Seguimiento</th>
                  <th className="px-4 py-3">Presupuestos</th>
                  <th className="px-4 py-3">Responsable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {opportunities.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No hay oportunidades con los filtros actuales.
                    </td>
                  </tr>
                ) : (
                  opportunities.map((opp) => {
                    const meta = OPPORTUNITY_STAGE_META[opp.stage];
                    const overdue =
                      opp.stage !== 'GANADA' &&
                      opp.stage !== 'PERDIDA' &&
                      isOverdue(opp.nextFollowUpAt);
                    return (
                      <tr
                        key={opp.id}
                        onClick={() => openDetail(opp.id)}
                        className="cursor-pointer hover:bg-slate-50"
                      >
                        <td className="px-4 py-3 font-semibold text-[#112240]">
                          <div>{opp.title}</div>
                          {opp.stage === 'GANADA' && opp.hasPurchaseOrder && (
                            <div className="text-xs font-normal text-emerald-700">
                              OC: {opp.purchaseOrderNumber || 'Sí'}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{opp.client.nombre}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                          >
                            {meta.label} ({opp.probability}%)
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#112240]">
                          {formatMoney(opp.estimatedAmount, opp.currency)}
                        </td>
                        <td className="px-4 py-3">
                          {opp.nextFollowUpAt ? (
                            <span className={overdue ? 'font-semibold text-rose-600' : 'text-slate-600'}>
                              {formatDate(opp.nextFollowUpAt)}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{opp._count?.quotes ?? 0}</td>
                        <td className="px-4 py-3 text-slate-600">{opp.owner.nombre}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Nueva Oportunidad */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#112240]">Nueva Oportunidad</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Título del negocio / proyecto *
                </label>
                <input
                  required
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ej: CCTV + Control de Accesos Planta Pilar"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Cliente *
                  </label>
                  <select
                    required
                    value={newClientId}
                    onChange={(e) => {
                      const val = e.target.value ? Number(e.target.value) : '';
                      setNewClientId(val);
                      setNewContactId('');
                    }}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                  >
                    <option value="">Seleccionar cliente...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Contacto
                  </label>
                  <select
                    value={newContactId}
                    onChange={(e) => setNewContactId(e.target.value ? Number(e.target.value) : '')}
                    disabled={!newClientId}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-[#29A8DC] focus:outline-none"
                  >
                    <option value="">Sin contacto específico</option>
                    {selectedNewClientContacts.map((ct) => (
                      <option key={ct.id} value={ct.id}>
                        {ct.nombre} {ct.cargo ? `(${ct.cargo})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Etapa</label>
                  <select
                    value={newStage}
                    onChange={(e) => setNewStage(e.target.value as OpportunityStage)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                  >
                    {OPPORTUNITY_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {OPPORTUNITY_STAGE_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Monto estimado
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Moneda</label>
                  <select
                    value={newCurrency}
                    onChange={(e) => setNewCurrency(e.target.value as Currency)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                  >
                    <option value="USD">USD</option>
                    <option value="ARS">ARS</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Origen del lead
                  </label>
                  <select
                    value={newSource}
                    onChange={(e) => setNewSource(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                  >
                    <option value="">Seleccionar...</option>
                    {SOURCE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {isPrivileged && owners.length > 0 && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Responsable
                    </label>
                    <select
                      value={newOwnerId}
                      onChange={(e) => setNewOwnerId(e.target.value ? Number(e.target.value) : '')}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                    >
                      <option value="">Asignarme a mí</option>
                      {owners.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Fecha estimada de cierre
                  </label>
                  <input
                    type="date"
                    value={newExpectedClose}
                    onChange={(e) => setNewExpectedClose(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Próximo seguimiento
                  </label>
                  <input
                    type="date"
                    value={newNextFollowUp}
                    onChange={(e) => setNewNextFollowUp(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Notas</label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
                >
                  {creating ? 'Creando...' : 'Crear Oportunidad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Cierre (Ganada con OC / Perdida con motivo) */}
      {stagePrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#112240]">
                {stagePrompt.targetStage === 'GANADA'
                  ? 'Marcar Oportunidad como Ganada'
                  : 'Marcar Oportunidad como Perdida'}
              </h2>
              <button
                type="button"
                onClick={() => setStagePrompt(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmStagePrompt} className="mt-4 space-y-4">
              <p className="text-sm text-slate-600">
                Oportunidad: <span className="font-semibold text-[#112240]">{stagePrompt.opp.title}</span>
              </p>

              {stagePrompt.targetStage === 'GANADA' ? (
                <div className="space-y-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={promptHasPO}
                      onChange={(e) => setPromptHasPO(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#29A8DC]"
                    />
                    ¿El cliente emitió Orden de Compra (OC)?
                  </label>

                  {promptHasPO && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          N° Orden de Compra
                        </label>
                        <input
                          type="text"
                          value={promptPONumber}
                          onChange={(e) => setPromptPONumber(e.target.value)}
                          placeholder="OC-2026-0045"
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Fecha de OC
                        </label>
                        <input
                          type="date"
                          value={promptPODate}
                          onChange={(e) => setPromptPODate(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Motivo principal de pérdida *
                    </label>
                    <select
                      value={promptLostReason}
                      onChange={(e) => setPromptLostReason(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                    >
                      {LOST_REASON_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Detalle adicional (opcional)
                    </label>
                    <textarea
                      rows={2}
                      value={promptLostDetail}
                      onChange={(e) => setPromptLostDetail(e.target.value)}
                      placeholder="Comentarios sobre el cierre..."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setStagePrompt(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingStage}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                    stagePrompt.targetStage === 'GANADA'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {savingStage ? 'Guardando...' : 'Confirmar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Drawer lateral de Detalle */}
      {(selectedOpp || loadingDetail) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {selectedOpp?.client.nombre || 'Cargando...'}
                </div>
                <h2 className="text-lg font-bold text-[#112240]">
                  {selectedOpp?.title || 'Detalle de Oportunidad'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {selectedOpp && (
                  <button
                    type="button"
                    onClick={() => handleDeleteOpportunity(selectedOpp)}
                    title="Eliminar oportunidad"
                    className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeDetail}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {loadingDetail || !selectedOpp ? (
              <div className="p-8 text-center text-sm text-slate-500">Cargando detalle...</div>
            ) : (
              <div className="flex-1 space-y-6 overflow-y-auto p-6">
                {(() => {
                  const hasQuotes = (selectedOpp.quotes?.length ?? 0) > 0;
                  const hasApproved = (selectedOpp.quotes || []).some((q) => q.status === 'APPROVED');
                  const hasProj = (selectedOpp.projects?.length ?? 0) > 0;
                  const step: 1 | 2 | 3 | 4 | 5 = hasProj
                    ? 4
                    : selectedOpp.stage === 'GANADA'
                      ? 3
                      : hasQuotes || selectedOpp.stage === 'COTIZACION' || selectedOpp.stage === 'NEGOCIACION'
                        ? 2
                        : 1;
                  const nextLabel = hasProj
                    ? 'Ir al Proyecto'
                    : selectedOpp.stage === 'GANADA'
                      ? 'Lanzar Proyecto'
                      : hasApproved
                        ? 'Marcar Ganada'
                        : 'Armar Presupuesto';
                  const nextHint = hasProj
                    ? 'El proyecto ya está en marcha.'
                    : selectedOpp.stage === 'GANADA'
                      ? 'Creá el proyecto con su cronograma Gantt y materiales en 3 pasos.'
                      : 'Creá o enviá una cotización vinculada a esta oportunidad.';
                  return (
                    <LifecycleStepper
                      currentStep={step}
                      nextActionLabel={nextLabel}
                      nextActionHint={nextHint}
                      nextActionTo={
                        hasProj
                          ? `/projects/${selectedOpp.projects![0].id}`
                          : selectedOpp.stage !== 'GANADA' && !hasApproved
                            ? `/quotes/new?opportunityId=${selectedOpp.id}&clientId=${selectedOpp.clientId}&projectName=${encodeURIComponent(selectedOpp.title)}`
                            : undefined
                      }
                      onNextAction={
                        !hasProj && selectedOpp.stage === 'GANADA' && isPrivileged
                          ? () => setShowLaunchWizard(true)
                          : undefined
                      }
                    />
                  );
                })()}

                {/* Formulario de datos generales */}
                <form onSubmit={handleSaveDetail} className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Título</label>
                    <input
                      type="text"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Etapa</label>
                      <select
                        value={editStage}
                        onChange={(e) => {
                          const st = e.target.value as OpportunityStage;
                          setEditStage(st);
                          setEditProbability(OPPORTUNITY_STAGE_META[st].defaultProbability);
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                      >
                        {OPPORTUNITY_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {OPPORTUNITY_STAGE_META[st].label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Probabilidad (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={editProbability}
                        onChange={(e) => setEditProbability(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Contacto
                      </label>
                      <select
                        value={editContactId}
                        onChange={(e) =>
                          setEditContactId(e.target.value ? Number(e.target.value) : '')
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                      >
                        <option value="">Sin contacto</option>
                        {(selectedOpp.client.contacts || []).map((ct) => (
                          <option key={ct.id} value={ct.id}>
                            {ct.nombre} {ct.cargo ? `(${ct.cargo})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Monto Estimado
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={editAmount}
                        onChange={(e) => setEditAmount(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Moneda</label>
                      <select
                        value={editCurrency}
                        onChange={(e) => setEditCurrency(e.target.value as Currency)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                      >
                        <option value="USD">USD</option>
                        <option value="ARS">ARS</option>
                      </select>
                    </div>
                    {isPrivileged && owners.length > 0 && (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Responsable
                        </label>
                        <select
                          value={editOwnerId}
                          onChange={(e) =>
                            setEditOwnerId(e.target.value ? Number(e.target.value) : '')
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                        >
                          {owners.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.nombre}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Cierre estimado
                      </label>
                      <input
                        type="date"
                        value={editExpectedClose}
                        onChange={(e) => setEditExpectedClose(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Próx. seguimiento
                      </label>
                      <input
                        type="date"
                        value={editNextFollowUp}
                        onChange={(e) => setEditNextFollowUp(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Origen
                      </label>
                      <input
                        type="text"
                        value={editSource}
                        onChange={(e) => setEditSource(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                      />
                    </div>
                  </div>

                  {editStage === 'GANADA' && (
                    <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                      <label className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                        <input
                          type="checkbox"
                          checked={editHasPO}
                          onChange={(e) => setEditHasPO(e.target.checked)}
                          className="h-4 w-4 rounded border-emerald-300 text-emerald-600"
                        />
                        Orden de Compra (OC) recibida
                      </label>
                      {editHasPO && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <input
                            type="text"
                            value={editPONumber}
                            onChange={(e) => setEditPONumber(e.target.value)}
                            placeholder="N° de Orden de Compra"
                            className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-sm focus:outline-none"
                          />
                          <input
                            type="date"
                            value={editPODate}
                            onChange={(e) => setEditPODate(e.target.value)}
                            className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-sm focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {editStage === 'PERDIDA' && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-rose-700">
                        Motivo de pérdida
                      </label>
                      <input
                        type="text"
                        value={editLostReason}
                        onChange={(e) => setEditLostReason(e.target.value)}
                        className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Notas</label>
                    <textarea
                      rows={2}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingDetail}
                      className="rounded-lg bg-[#112240] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a3461] disabled:opacity-50"
                    >
                      {savingDetail ? 'Guardando...' : 'Guardar cambios'}
                    </button>
                  </div>
                </form>

                {/* Relevamiento Preventa (Nexus Stage-Gate) */}
                <PreventaSection
                  opportunityId={selectedOpp.id}
                  preventa={selectedOpp.preventa}
                  onUpdated={async () => {
                    await openDetail(selectedOpp.id);
                  }}
                />

                {/* Puente a Proyecto (Fase 2) */}
                {selectedOpp.stage === 'GANADA' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                        Ejecución de Proyecto
                      </div>
                      <div className="text-xs text-emerald-700">
                        {selectedOpp.projects && selectedOpp.projects.length > 0
                          ? `Proyecto creado: ${selectedOpp.projects[0].code} — ${selectedOpp.projects[0].name}`
                          : 'Convertí esta oportunidad ganada en un proyecto con fases, tareas y materiales.'}
                      </div>
                    </div>
                    {selectedOpp.projects && selectedOpp.projects.length > 0 ? (
                      <Link
                        to={`/projects/${selectedOpp.projects[0].id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <FolderKanban className="h-3.5 w-3.5" />
                        Ir al Proyecto
                      </Link>
                    ) : (
                      isPrivileged && (
                        <button
                          type="button"
                          onClick={() => setShowLaunchWizard(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          <FolderKanban className="h-3.5 w-3.5" />
                          Lanzar Proyecto (Wizard)
                        </button>
                      )
                    )}
                  </div>
                )}

                {/* Presupuestos vinculados */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#112240]">
                      Presupuestos vinculados ({selectedOpp.quotes?.length ?? 0})
                    </h3>
                    <Link
                      to={`/quotes/new?opportunityId=${selectedOpp.id}&clientId=${selectedOpp.clientId}&projectName=${encodeURIComponent(selectedOpp.title)}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Nuevo Presupuesto
                    </Link>
                  </div>

                  {(selectedOpp.quotes || []).length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                      Todavía no hay presupuestos asociados a esta oportunidad.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(selectedOpp.quotes || []).map((qt) => {
                        const statusMeta = QUOTE_STATUS_META[qt.status];
                        return (
                          <Link
                            key={qt.id}
                            to={`/quotes/${qt.id}`}
                            className="flex items-center justify-between rounded-lg border border-slate-200 p-3 transition hover:border-[#29A8DC] hover:bg-slate-50"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-[#112240]">
                                  {qt.numero} (v{qt.version})
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                                >
                                  {statusMeta.label}
                                </span>
                              </div>
                              <div className="mt-0.5 text-xs text-slate-500">
                                {qt.projectName || 'Sin título'} · Vence: {formatDate(qt.validUntil)}
                              </div>
                            </div>
                            <div className="text-right text-sm font-bold text-[#112240]">
                              {formatMoney(qt.total, qt.currency)}
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Bitácora de Actividades */}
                <div className="space-y-3">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#112240]">
                    <MessageSquarePlus className="h-4 w-4 text-[#29A8DC]" />
                    Bitácora de Seguimiento
                  </h3>

                  <form
                    onSubmit={handleAddActivity}
                    className="space-y-2.5 rounded-xl border border-slate-200 p-3"
                  >
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <select
                        value={actType}
                        onChange={(e) => setActType(e.target.value as ActivityType)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-[#29A8DC] focus:outline-none"
                      >
                        {Object.entries(ACTIVITY_TYPE_META).map(([key, meta]) => (
                          <option key={key} value={key}>
                            {meta.label}
                          </option>
                        ))}
                      </select>

                      <label className="flex items-center gap-2 text-xs text-slate-600 sm:col-span-2">
                        <input
                          type="checkbox"
                          checked={actPending}
                          onChange={(e) => setActPending(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-[#29A8DC]"
                        />
                        Agendar como tarea pendiente
                      </label>
                    </div>

                    <textarea
                      rows={2}
                      required
                      value={actSummary}
                      onChange={(e) => setActSummary(e.target.value)}
                      placeholder="Ej: Llamé a compras, pidieron ajustar cantidades de cámaras..."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {actPending && (
                          <label className="flex items-center gap-1 text-xs text-slate-500">
                            <Calendar className="h-3.5 w-3.5" />
                            Vence:
                            <input
                              type="date"
                              value={actDueAt}
                              onChange={(e) => setActDueAt(e.target.value)}
                              className="rounded border border-slate-200 px-2 py-1 text-xs"
                            />
                          </label>
                        )}
                        <label className="flex items-center gap-1 text-xs text-slate-500">
                          Próx. seguimiento:
                          <input
                            type="date"
                            value={actNextFollowUp}
                            onChange={(e) => setActNextFollowUp(e.target.value)}
                            className="rounded border border-slate-200 px-2 py-1 text-xs"
                          />
                        </label>
                      </div>

                      <button
                        type="submit"
                        disabled={savingActivity}
                        className="rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
                      >
                        {savingActivity ? 'Guardando...' : 'Registrar'}
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2">
                    {(selectedOpp.activities || []).length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                        Sin actividades registradas aún.
                      </div>
                    ) : (
                      (selectedOpp.activities || []).map((act) => {
                        const meta = ACTIVITY_TYPE_META[act.type];
                        return (
                          <div
                            key={act.id}
                            className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3"
                          >
                            <div className="flex items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={act.completed}
                                onChange={() => handleToggleActivity(act.id, act.completed)}
                                title={act.completed ? 'Marcar pendiente' : 'Marcar completada'}
                                className="mt-1 h-4 w-4 rounded border-slate-300 text-[#29A8DC]"
                              />
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                                  >
                                    {meta.label}
                                  </span>
                                  <span className="text-[11px] text-slate-400">
                                    {act.user?.nombre || 'Usuario'} · {formatDate(act.createdAt)}
                                  </span>
                                  {!act.completed && act.dueAt && (
                                    <span className="text-[11px] font-medium text-amber-600">
                                      Vence: {formatDate(act.dueAt)}
                                    </span>
                                  )}
                                </div>
                                <p
                                  className={`mt-1 text-sm ${
                                    act.completed
                                      ? 'text-slate-700'
                                      : 'font-medium text-[#112240]'
                                  }`}
                                >
                                  {act.summary}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteActivity(act.id)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <NewDealWizardModal
        open={showDealWizard}
        onClose={() => setShowDealWizard(false)}
        onCreated={async (oppId) => {
          await loadOpportunities();
          openDetail(oppId);
        }}
      />

      <LaunchProjectWizardModal
        open={showLaunchWizard}
        onClose={() => setShowLaunchWizard(false)}
        initialOpportunity={selectedOpp}
      />
    </div>
  );
}
