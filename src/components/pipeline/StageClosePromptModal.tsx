import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Opportunity } from '../../types';
import { LOST_REASON_OPTIONS, type StagePromptState, toDateInputValue } from './types';

interface StageClosePromptModalProps {
  prompt: StagePromptState | null;
  onClose: () => void;
  onConfirm: (
    opp: Opportunity,
    targetStage: 'GANADA' | 'PERDIDA',
    extra: Record<string, unknown>,
  ) => Promise<void>;
}

export function StageClosePromptModal({ prompt, onClose, onConfirm }: StageClosePromptModalProps) {
  const [hasPO, setHasPO] = useState(false);
  const [poNumber, setPONumber] = useState('');
  const [poDate, setPODate] = useState('');
  const [lostReason, setLostReason] = useState('Precio');
  const [lostDetail, setLostDetail] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!prompt) return;
    if (prompt.targetStage === 'GANADA') {
      setHasPO(Boolean(prompt.opp.hasPurchaseOrder));
      setPONumber(prompt.opp.purchaseOrderNumber || '');
      setPODate(toDateInputValue(prompt.opp.purchaseOrderDate));
    } else {
      setLostReason('Precio');
      setLostDetail('');
    }
  }, [prompt]);

  if (!prompt) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (prompt.targetStage === 'GANADA') {
        await onConfirm(prompt.opp, 'GANADA', {
          hasPurchaseOrder: hasPO,
          purchaseOrderNumber: hasPO ? poNumber.trim() || null : null,
          purchaseOrderDate: hasPO ? poDate || null : null,
        });
      } else {
        const finalReason =
          lostReason === 'Otro' && lostDetail.trim()
            ? lostDetail.trim()
            : lostDetail.trim()
              ? `${lostReason}: ${lostDetail.trim()}`
              : lostReason;
        await onConfirm(prompt.opp, 'PERDIDA', { lostReason: finalReason });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-lg font-bold text-[#112240]">
            {prompt.targetStage === 'GANADA'
              ? 'Marcar Oportunidad como Ganada'
              : 'Marcar Oportunidad como Perdida'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <p className="text-sm text-slate-600">
            Oportunidad: <span className="font-semibold text-[#112240]">{prompt.opp.title}</span>
          </p>

          {prompt.targetStage === 'GANADA' ? (
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={hasPO}
                  onChange={(e) => setHasPO(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#29A8DC]"
                />
                ¿El cliente emitió Orden de Compra (OC)?
              </label>

              {hasPO && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      N° Orden de Compra
                    </label>
                    <input
                      type="text"
                      value={poNumber}
                      onChange={(e) => setPONumber(e.target.value)}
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
                      value={poDate}
                      onChange={(e) => setPODate(e.target.value)}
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
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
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
                  value={lostDetail}
                  onChange={(e) => setLostDetail(e.target.value)}
                  placeholder="Comentarios sobre el cierre..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                prompt.targetStage === 'GANADA'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {saving ? 'Guardando...' : 'Confirmar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
