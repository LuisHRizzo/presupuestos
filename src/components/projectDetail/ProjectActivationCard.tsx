import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { api } from '../../lib/api';
import type { ProjectDetail } from '../../types';

interface ProjectActivationCardProps {
  project: ProjectDetail;
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
  onRequestReopenActivation: () => void;
}

export function ProjectActivationCard({
  project,
  onReload,
  onError,
  onRequestReopenActivation,
}: ProjectActivationCardProps) {
  const [docsVerified, setDocsVerified] = useState(Boolean(project.activationDocsVerified));
  const [commVerified, setCommVerified] = useState(Boolean(project.activationCommercialVerified));
  const [handoffVerified, setHandoffVerified] = useState(
    Boolean(project.activationHandoffVerified),
  );
  const [savingActivation, setSavingActivation] = useState(false);

  useEffect(() => {
    setDocsVerified(Boolean(project.activationDocsVerified));
    setCommVerified(Boolean(project.activationCommercialVerified));
    setHandoffVerified(Boolean(project.activationHandoffVerified));
  }, [
    project.activationDocsVerified,
    project.activationCommercialVerified,
    project.activationHandoffVerified,
  ]);

  const handleActivationSubmit = async (action: 'save' | 'complete') => {
    setSavingActivation(true);
    onError('');
    try {
      await api.put(`/api/projects/${project.id}/activation`, {
        action,
        activationDocsVerified: docsVerified,
        activationCommercialVerified: commVerified,
        activationHandoffVerified: handoffVerified,
      });
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error guardando activación');
    } finally {
      setSavingActivation(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckCircle2
            className={`h-4 w-4 ${
              project.activationCompleted ? 'text-emerald-600' : 'text-amber-500'
            }`}
          />
          <span className="text-sm font-bold text-[#112240]">
            Checklist de Activación ("Listo para Obra")
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              project.activationCompleted
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {project.activationCompleted
              ? 'Aprobado para Obra'
              : project.saleMode === 'VENTA_RAPIDA'
                ? 'Opcional (Venta Rápida)'
                : 'Requerido antes de En Obra'}
          </span>
        </div>

        {project.activationCompleted ? (
          !project.isLocked && (
            <button
              type="button"
              onClick={onRequestReopenActivation}
              className="text-xs font-semibold text-amber-700 hover:underline"
            >
              Reabrir activación
            </button>
          )
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={savingActivation || Boolean(project.isLocked)}
              onClick={() => handleActivationSubmit('save')}
              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Guardar
            </button>
            <button
              type="button"
              disabled={
                savingActivation ||
                Boolean(project.isLocked) ||
                !docsVerified ||
                !commVerified ||
                !handoffVerified
              }
              onClick={() => handleActivationSubmit('complete')}
              className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
            >
              Completar Activación
            </button>
          </div>
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            disabled={Boolean(project.activationCompleted) || Boolean(project.isLocked)}
            checked={docsVerified}
            onChange={(e) => setDocsVerified(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Documentación y OC verificadas
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            disabled={Boolean(project.activationCompleted) || Boolean(project.isLocked)}
            checked={commVerified}
            onChange={(e) => setCommVerified(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Condición comercial confirmada
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            disabled={Boolean(project.activationCompleted) || Boolean(project.isLocked)}
            checked={handoffVerified}
            onChange={(e) => setHandoffVerified(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Traspaso a equipo de obra confirmado
        </label>
      </div>
    </div>
  );
}
