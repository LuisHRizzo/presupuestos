import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Kanban, List, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { NewDealWizardModal } from '../components/wizards/NewDealWizardModal';
import { LaunchProjectWizardModal } from '../components/wizards/LaunchProjectWizardModal';
import { PipelineKpisAndFilters } from '../components/pipeline/PipelineKpisAndFilters';
import { PipelineKanbanBoard } from '../components/pipeline/PipelineKanbanBoard';
import { PipelineListTable } from '../components/pipeline/PipelineListTable';
import { StageClosePromptModal } from '../components/pipeline/StageClosePromptModal';
import { OpportunityDetailDrawer } from '../components/pipeline/OpportunityDetailDrawer';
import {
  EMPTY_METRICS,
  type PipelineOwner,
  type StagePromptState,
} from '../components/pipeline/types';
import type {
  Opportunity,
  OpportunityListResponse,
  OpportunityMetrics,
  OpportunityStage,
} from '../types';

export function PipelinePage() {
  const { isPrivileged } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showDealWizard, setShowDealWizard] = useState(false);
  const [showLaunchWizard, setShowLaunchWizard] = useState(false);

  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [metrics, setMetrics] = useState<OpportunityMetrics>(EMPTY_METRICS);
  const [owners, setOwners] = useState<PipelineOwner[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');

  const [q, setQ] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('');
  const [ownerFilter, setOwnerFilter] = useState<string>('');
  const [currencyFilter, setCurrencyFilter] = useState<string>('');
  const [clientFilter, setClientFilter] = useState<string>(
    () => searchParams.get('clientId') || '',
  );

  const [stagePrompt, setStagePrompt] = useState<StagePromptState | null>(null);
  const [selectedOpp, setSelectedOpp] = useState<Opportunity | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadAux = useCallback(async () => {
    if (!isPrivileged) return;
    try {
      const ownersRes = await api.get<PipelineOwner[]>('/api/opportunities/owners');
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

  const openDetail = useCallback(async (id: number) => {
    setLoadingDetail(true);
    try {
      const opp = await api.get<Opportunity>(`/api/opportunities/${id}`);
      setSelectedOpp(opp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando detalle');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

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
    if (targetStage === 'GANADA' || targetStage === 'PERDIDA') {
      setStagePrompt({ opp, targetStage });
      return;
    }
    commitStageChange(opp, targetStage);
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

  return (
    <div className="space-y-6">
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
                viewMode === 'list' ? 'bg-[#112240] text-white' : 'text-slate-600 hover:bg-slate-50'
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

      <PipelineKpisAndFilters
        metrics={metrics}
        q={q}
        stageFilter={stageFilter}
        currencyFilter={currencyFilter}
        ownerFilter={ownerFilter}
        clientFilter={clientFilter}
        isPrivileged={isPrivileged}
        owners={owners}
        onChangeQ={setQ}
        onChangeStage={setStageFilter}
        onChangeCurrency={setCurrencyFilter}
        onChangeOwner={setOwnerFilter}
        onClearClient={() => {
          setClientFilter('');
          const next = new URLSearchParams(searchParams);
          next.delete('clientId');
          setSearchParams(next, { replace: true });
        }}
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Cargando embudo comercial...
        </div>
      ) : viewMode === 'kanban' ? (
        <PipelineKanbanBoard
          opportunities={opportunities}
          groupedByStage={groupedByStage}
          onOpenDetail={openDetail}
          onRequestStageChange={requestStageChange}
        />
      ) : (
        <PipelineListTable opportunities={opportunities} onOpenDetail={openDetail} />
      )}

      <StageClosePromptModal
        prompt={stagePrompt}
        onClose={() => setStagePrompt(null)}
        onConfirm={commitStageChange}
      />

      <OpportunityDetailDrawer
        opp={selectedOpp}
        loading={loadingDetail}
        isPrivileged={isPrivileged}
        owners={owners}
        onClose={closeDetail}
        onDelete={handleDeleteOpportunity}
        onRefreshDetail={openDetail}
        onRefreshAll={async (id) => {
          await Promise.all([openDetail(id), loadOpportunities()]);
        }}
        onLaunchProject={() => setShowLaunchWizard(true)}
        onError={setError}
      />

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
