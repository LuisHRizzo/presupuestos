import React, { useState } from 'react';
import { Layers, X } from 'lucide-react';
import { api } from '../../lib/api';
import type { GanttTemplateKey } from '../../types';
import { TEMPLATE_OPTIONS, formatUtcYmd, todayUtcMs } from './ganttUtils';

interface GanttTemplateModalProps {
  open: boolean;
  projectId: number;
  defaultStartDate?: string | null;
  onClose: () => void;
  onApplied: () => Promise<void>;
  onError: (msg: string) => void;
}

export function GanttTemplateModal({
  open,
  projectId,
  defaultStartDate,
  onClose,
  onApplied,
  onError,
}: GanttTemplateModalProps) {
  const [templateKey, setTemplateKey] = useState<GanttTemplateKey>('CCTV_ESTANDAR');
  const [templateStart, setTemplateStart] = useState(() =>
    defaultStartDate ? defaultStartDate.slice(0, 10) : formatUtcYmd(todayUtcMs()),
  );
  const [applying, setApplying] = useState(false);

  if (!open) return null;

  const handleApplyTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplying(true);
    onError('');
    try {
      await api.post(`/api/projects/${projectId}/apply-template`, {
        templateKey,
        startDate: templateStart || undefined,
      });
      onClose();
      await onApplied();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error aplicando plantilla');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleApplyTemplate}
        className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#112240]">
            <Layers className="h-4 w-4 text-[#29A8DC]" />
            Aplicar Plantilla de Cronograma
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2">
          {TEMPLATE_OPTIONS.map((opt) => (
            <label
              key={opt.key}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${
                templateKey === opt.key
                  ? 'border-[#29A8DC] bg-sky-50/50'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="templateKey"
                checked={templateKey === opt.key}
                onChange={() => setTemplateKey(opt.key)}
                className="mt-1"
              />
              <div>
                <div className="text-sm font-bold text-[#112240]">{opt.label}</div>
                <div className="text-xs text-slate-500">{opt.desc}</div>
              </div>
            </label>
          ))}
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Fecha de inicio del cronograma
          </label>
          <input
            required
            type="date"
            value={templateStart}
            onChange={(e) => setTemplateStart(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={applying}
            className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4]"
          >
            {applying ? 'Generando...' : 'Generar Cronograma'}
          </button>
        </div>
      </form>
    </div>
  );
}
