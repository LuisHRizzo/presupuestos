import type React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { UpdateCandidateInfo } from '../../types/updates';

interface UpdateConfirmModalProps {
  candidate: UpdateCandidateInfo;
  password: string;
  actionBusy: boolean;
  onChangePassword: (value: string) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function UpdateConfirmModal({
  candidate,
  password,
  actionBusy,
  onChangePassword,
  onCancel,
  onSubmit,
}: UpdateConfirmModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <div>
            <h3 className="text-base font-bold text-[#112240]">
              Confirmar actualización ({candidate.label})
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Guardá tus cambios. Se hará un respaldo y la aplicación dejará de responder durante
              unos instantes. ¿Querés actualizar Desarrollo ahora?
            </p>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Confirmá tu contraseña de administrador
          </label>
          <input
            type="password"
            required
            autoFocus
            value={password}
            onChange={(e) => onChangePassword(e.target.value)}
            placeholder="Contraseña actual"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={actionBusy || !password.trim()}
            className="rounded-lg bg-[#00a3e0] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008ec4] disabled:opacity-50"
          >
            {actionBusy ? 'Iniciando...' : 'Confirmar y actualizar'}
          </button>
        </div>
      </form>
    </div>
  );
}
