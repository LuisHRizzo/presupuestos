import React, { useEffect, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';

interface Props {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  variant?: 'danger' | 'primary';
  loading?: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: (data: { currentPassword: string; justification: string }) => void;
}

export function SecurityConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirmar',
  variant = 'danger',
  loading = false,
  error = '',
  onCancel,
  onConfirm,
}: Props) {
  const [justification, setJustification] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');

  useEffect(() => {
    if (open) {
      setJustification('');
      setCurrentPassword('');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm({ currentPassword, justification: justification.trim() });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <ShieldAlert
              className={`h-5 w-5 ${variant === 'danger' ? 'text-rose-600' : 'text-[#29A8DC]'}`}
            />
            <h3 className="text-base font-bold text-[#112240]">{title}</h3>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="rounded p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-600">{description}</p>

        {error && (
          <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Justificación (mín. 6 caracteres) *
            </label>
            <textarea
              required
              minLength={6}
              rows={2}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Explicá el motivo de esta acción..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Tu contraseña actual *
            </label>
            <input
              required
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#29A8DC] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                variant === 'danger'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-[#29A8DC] hover:bg-[#2295c4]'
              }`}
            >
              {loading ? 'Procesando...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
