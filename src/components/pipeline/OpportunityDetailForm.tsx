import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { OPPORTUNITY_STAGES, OPPORTUNITY_STAGE_META } from '../../lib/format';
import type { Currency, Opportunity, OpportunityStage } from '../../types';
import { type PipelineOwner, toDateInputValue } from './types';

interface OpportunityDetailFormProps {
  opp: Opportunity;
  isPrivileged: boolean;
  owners: PipelineOwner[];
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}

export function OpportunityDetailForm({
  opp,
  isPrivileged,
  owners,
  onSaved,
  onError,
}: OpportunityDetailFormProps) {
  const [saving, setSaving] = useState(false);
  const [editTitle, setEditTitle] = useState(opp.title);
  const [editStage, setEditStage] = useState<OpportunityStage>(opp.stage);
  const [editProbability, setEditProbability] = useState(opp.probability);
  const [editAmount, setEditAmount] = useState(String(opp.estimatedAmount ?? 0));
  const [editCurrency, setEditCurrency] = useState<Currency>(opp.currency);
  const [editContactId, setEditContactId] = useState<number | ''>(opp.contactId ?? '');
  const [editOwnerId, setEditOwnerId] = useState<number | ''>(opp.ownerId);
  const [editExpectedClose, setEditExpectedClose] = useState(
    toDateInputValue(opp.expectedCloseDate),
  );
  const [editNextFollowUp, setEditNextFollowUp] = useState(toDateInputValue(opp.nextFollowUpAt));
  const [editSource, setEditSource] = useState(opp.source || '');
  const [editNotes, setEditNotes] = useState(opp.notes || '');
  const [editLostReason, setEditLostReason] = useState(opp.lostReason || '');
  const [editHasPO, setEditHasPO] = useState(Boolean(opp.hasPurchaseOrder));
  const [editPONumber, setEditPONumber] = useState(opp.purchaseOrderNumber || '');
  const [editPODate, setEditPODate] = useState(toDateInputValue(opp.purchaseOrderDate));

  useEffect(() => {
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
  }, [opp]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError('');
    try {
      await api.patch<Opportunity>(`/api/opportunities/${opp.id}`, {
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
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error guardando oportunidad');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
    >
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
          <label className="mb-1 block text-xs font-semibold text-slate-600">Contacto</label>
          <select
            value={editContactId}
            onChange={(e) => setEditContactId(e.target.value ? Number(e.target.value) : '')}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
          >
            <option value="">Sin contacto</option>
            {(opp.client.contacts || []).map((ct) => (
              <option key={ct.id} value={ct.id}>
                {ct.nombre} {ct.cargo ? `(${ct.cargo})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Monto Estimado</label>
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
            <label className="mb-1 block text-xs font-semibold text-slate-600">Responsable</label>
            <select
              value={editOwnerId}
              onChange={(e) => setEditOwnerId(e.target.value ? Number(e.target.value) : '')}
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
          <label className="mb-1 block text-xs font-semibold text-slate-600">Cierre estimado</label>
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
          <label className="mb-1 block text-xs font-semibold text-slate-600">Origen</label>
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
          disabled={saving}
          className="rounded-lg bg-[#112240] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a3461] disabled:opacity-50"
        >
          {saving ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </div>
    </form>
  );
}
