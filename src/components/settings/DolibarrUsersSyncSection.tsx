import { Download, Upload } from 'lucide-react';
import { api } from '../../lib/api';

interface DolibarrUsersSyncSectionProps {
  busy: boolean;
  runAction: (fn: () => Promise<string>, fallbackErr: string) => void;
}

export function DolibarrUsersSyncSection({ busy, runAction }: DolibarrUsersSyncSectionProps) {
  return (
    <div className="border-t border-slate-100 pt-4">
      <div className="mb-2 text-xs font-semibold text-slate-600">
        Usuarios y Equipo (Instaladores / PM)
      </div>
      <p className="mb-3 text-[11px] text-slate-500">
        Los usuarios nuevos importados desde Dolibarr se crean con rol INSTALADOR y clave inicial{' '}
        <span className="font-mono font-semibold">Iotek2026!</span> (podés editarlos luego en la
        pestaña Usuarios).
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            runAction(async () => {
              const res = await api.post<{
                fetched: number;
                created: number;
                updated: number;
                skipped: number;
              }>('/api/dolibarr/users/sync-pull', {});
              return `Usuarios importados (${res.fetched} en Dolibarr): +${res.created} nuevos, ${res.updated} vinculados, ${res.skipped} omitidos.`;
            }, 'Error importando usuarios')
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          Importar Usuarios
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() =>
            runAction(async () => {
              const res = await api.post<{
                total: number;
                pushed: number;
                errors: Array<{ email: string; error: string }>;
              }>('/api/dolibarr/users/sync-push', {});
              return `Usuarios enviados: ${res.pushed}/${res.total}.${
                res.errors.length > 0 ? ` (${res.errors.length} con error)` : ''
              }`;
            }, 'Error enviando usuarios')
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#112240] hover:bg-slate-50 disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          Enviar Usuarios
        </button>
      </div>
    </div>
  );
}
