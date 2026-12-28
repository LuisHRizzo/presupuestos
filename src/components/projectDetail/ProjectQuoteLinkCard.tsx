import { useEffect, useMemo, useState } from 'react';
import { Link2, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import type { PaginatedResponse, ProjectDetail, Quote } from '../../types';

interface ProjectQuoteLinkCardProps {
  project: ProjectDetail;
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
}

export function ProjectQuoteLinkCard({ project, onReload, onError }: ProjectQuoteLinkCardProps) {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [selectedQuoteId, setSelectedQuoteId] = useState<number | ''>(project.quoteId ?? '');
  const [importMaterials, setImportMaterials] = useState(true);
  const [createDefaultPhases, setCreateDefaultPhases] = useState(true);
  const [updateBudget, setUpdateBudget] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setSelectedQuoteId(project.quoteId ?? '');
  }, [project.quoteId]);

  useEffect(() => {
    let active = true;
    api
      .get<PaginatedResponse<Quote>>('/api/quotes?pageSize=100')
      .then((res) => {
        if (active) setQuotes(res.items || []);
      })
      .catch(() => {
        // Silencioso si no se pudo cargar el selector de presupuestos
      });
    return () => {
      active = false;
    };
  }, []);

  const sortedQuotes = useMemo(() => {
    return [...quotes].sort((a, b) => {
      const aMatch = a.clientId === project.clientId ? 0 : 1;
      const bMatch = b.clientId === project.clientId ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [quotes, project.clientId]);

  const handleLinkAndSync = async () => {
    if (!selectedQuoteId) return;
    setSyncing(true);
    setFeedback('');
    onError('');
    try {
      const res = await api.post<{
        quoteNumero: string;
        materialsAdded: number;
        phasesCreated: number;
      }>(`/api/projects/${project.id}/link-quote`, {
        quoteId: Number(selectedQuoteId),
        importMaterials,
        createDefaultPhases,
        updateBudget,
      });
      setFeedback(
        `Presupuesto ${res.quoteNumero} sincronizado (+${res.materialsAdded} ítems en Materiales, +${res.phasesCreated} fases).`,
      );
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error vinculando presupuesto');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="mb-5 rounded-xl border border-sky-200 bg-sky-50/50 p-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#112240]">
            <Link2 className="h-4 w-4 text-[#29A8DC]" />
            Presupuesto vinculado
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            {project.quote
              ? `Actualmente vinculado a ${project.quote.numero} (v${project.quote.version}).`
              : 'Sin presupuesto vinculado. Elegí uno para traer sus ítems a Materiales y crear las fases.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedQuoteId}
            onChange={(e) => setSelectedQuoteId(e.target.value ? Number(e.target.value) : '')}
            className="min-w-[260px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#112240]"
          >
            <option value="">Seleccionar presupuesto...</option>
            {sortedQuotes.map((q) => (
              <option key={q.id} value={q.id}>
                {q.numero} (v{q.version}) — {q.projectName || 'Sin título'}
                {q.client?.nombre ? ` · ${q.client.nombre}` : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selectedQuoteId || syncing}
            onClick={handleLinkAndSync}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#071A2B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0C3A5E] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing
              ? 'Sincronizando...'
              : project.quoteId === Number(selectedQuoteId)
                ? 'Sincronizar ítems'
                : 'Vincular y traer ítems'}
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-700">
        <label className="inline-flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={importMaterials}
            onChange={(e) => setImportMaterials(e.target.checked)}
          />
          Importar ítems a Materiales (sin duplicar)
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={createDefaultPhases}
            onChange={(e) => setCreateDefaultPhases(e.target.checked)}
          />
          Crear fases estándar si faltan
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={updateBudget}
            onChange={(e) => setUpdateBudget(e.target.checked)}
          />
          Actualizar monto presupuestado
        </label>
      </div>

      {feedback && (
        <div className="mt-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}
    </div>
  );
}
