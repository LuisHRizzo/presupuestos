import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../lib/api';
import type { CommissionStatus, ProjectSummary, User } from '../../types';

export interface CommissionModalState {
  id?: number;
  personType: 'USER' | 'EXTERNAL';
  projectId: number | '';
  userId: number | '';
  personName: string;
  roleLabel: string;
  commissionPct: number;
  baseAmount: string;
  paidAmount: string;
  exchangeRate: string;
  status: CommissionStatus;
  notes: string;
}

interface CommissionFormModalProps {
  modal: CommissionModalState | null;
  projects: ProjectSummary[];
  allUsers: User[];
  onChange: (next: CommissionModalState) => void;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}

export function CommissionFormModal({
  modal,
  projects,
  allUsers,
  onChange,
  onClose,
  onSaved,
  onError,
}: CommissionFormModalProps) {
  const [saving, setSaving] = useState(false);

  if (!modal) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError('');
    try {
      if (modal.id) {
        await api.patch(`/api/commissions/${modal.id}`, {
          ...(modal.personType === 'EXTERNAL' ? { personName: modal.personName.trim() } : {}),
          roleLabel: modal.roleLabel.trim() || null,
          commissionPct: modal.commissionPct,
          baseAmount: modal.baseAmount !== '' ? Number(modal.baseAmount) : undefined,
          paidAmount: modal.paidAmount !== '' ? Number(modal.paidAmount) : undefined,
          exchangeRate: modal.exchangeRate !== '' ? Number(modal.exchangeRate) : null,
          status: modal.status,
          notes: modal.notes.trim() || null,
        });
      } else {
        if (!modal.projectId) {
          onError('Seleccioná un proyecto.');
          setSaving(false);
          return;
        }
        if (modal.personType === 'USER' && !modal.userId) {
          onError('Seleccioná un usuario.');
          setSaving(false);
          return;
        }
        if (modal.personType === 'EXTERNAL' && modal.personName.trim().length < 2) {
          onError('Ingresá el nombre completo de la persona.');
          setSaving(false);
          return;
        }
        await api.post(`/api/projects/${modal.projectId}/commissions`, {
          ...(modal.personType === 'USER'
            ? { userId: Number(modal.userId) }
            : { personName: modal.personName.trim() }),
          roleLabel: modal.roleLabel.trim() || null,
          commissionPct: modal.commissionPct,
          ...(modal.baseAmount !== '' ? { baseAmount: Number(modal.baseAmount) } : {}),
          ...(modal.exchangeRate !== '' ? { exchangeRate: Number(modal.exchangeRate) } : {}),
          notes: modal.notes.trim() || null,
        });
      }
      onClose();
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error guardando comisión');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-[#112240]">
            {modal.id ? 'Editar Comisión' : 'Asignar Comisión a Proyecto'}
          </h2>
          <button type="button" onClick={onClose}>
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>

        {!modal.id && (
          <>
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => onChange({ ...modal, personType: 'USER' })}
                className={`rounded-md py-1.5 transition ${
                  modal.personType === 'USER'
                    ? 'bg-white text-[#112240] shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Usuario del sistema
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...modal, personType: 'EXTERNAL' })}
                className={`rounded-md py-1.5 transition ${
                  modal.personType === 'EXTERNAL'
                    ? 'bg-white text-[#112240] shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Persona externa
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Proyecto *</label>
              <select
                required
                value={modal.projectId}
                onChange={(e) => onChange({ ...modal, projectId: Number(e.target.value) || '' })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Seleccionar proyecto...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            {modal.personType === 'USER' ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Usuario *</label>
                <select
                  required
                  value={modal.userId}
                  onChange={(e) => {
                    const uid = Number(e.target.value) || '';
                    const selected = allUsers.find((u) => u.id === uid);
                    onChange({
                      ...modal,
                      userId: uid,
                      commissionPct: selected?.commissionPct ?? modal.commissionPct,
                    });
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Seleccionar usuario...</option>
                  {allUsers
                    .filter((u) => u.activo)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nombre} ({u.role} · {u.commissionPct ?? 0}%)
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  value={modal.personName}
                  onChange={(e) => onChange({ ...modal, personName: e.target.value })}
                  placeholder="Ej. Juan Pérez"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            )}
          </>
        )}

        {modal.id && modal.personType === 'EXTERNAL' && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Nombre completo *
            </label>
            <input
              type="text"
              required
              value={modal.personName}
              onChange={(e) => onChange({ ...modal, personName: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Rol / Participación
          </label>
          <input
            type="text"
            value={modal.roleLabel}
            onChange={(e) => onChange({ ...modal, roleLabel: e.target.value })}
            placeholder="Ej. Vendedor, Referido, PM, Colaborador"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Comisión (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="any"
              value={modal.commissionPct}
              onChange={(e) =>
                onChange({
                  ...modal,
                  commissionPct: Math.max(0, parseFloat(e.target.value) || 0),
                })
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Base Referencia (opcional)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={modal.baseAmount}
              onChange={(e) => onChange({ ...modal, baseAmount: e.target.value })}
              placeholder="Auto desde cotización"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {modal.id && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Estado</label>
              <select
                value={modal.status}
                onChange={(e) => onChange({ ...modal, status: e.target.value as CommissionStatus })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="PENDIENTE">Pendiente</option>
                <option value="PARCIAL">Parcial</option>
                <option value="PAGADA">Pagada</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Monto Pagado
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={modal.paidAmount}
                onChange={(e) => onChange({ ...modal, paidAmount: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Tipo de cambio (ARS/USD)
          </label>
          <input
            type="number"
            min="1"
            step="0.01"
            value={modal.exchangeRate}
            onChange={(e) => onChange({ ...modal, exchangeRate: e.target.value })}
            placeholder="Auto del proyecto / sistema"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Notas</label>
          <input
            type="text"
            value={modal.notes}
            onChange={(e) => onChange({ ...modal, notes: e.target.value })}
            placeholder="Observaciones o comprobante de pago..."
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
            disabled={saving}
            className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4]"
          >
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  );
}
