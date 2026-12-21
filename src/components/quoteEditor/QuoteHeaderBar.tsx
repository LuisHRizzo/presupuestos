import { Link } from 'react-router-dom';
import { ArrowLeft, CopyCheck, ExternalLink, Save, ShieldCheck } from 'lucide-react';

interface QuoteHeaderBarProps {
  isEdit: boolean;
  numero: string;
  isPrivileged: boolean;
  defaultReferenceMarkupPct: number;
  opportunityId: number | null;
  opportunityTitle: string;
  managerApproved: boolean;
  managerApprovedByName: string;
  approvingManager: boolean;
  shareToken: string;
  saving: boolean;
  toast: string;
  error: string;
  onBack: () => void;
  onCopyShareLink: () => void;
  onToggleManagerApprove: () => void;
  onSave: () => void;
}

export function QuoteHeaderBar({
  isEdit,
  numero,
  isPrivileged,
  defaultReferenceMarkupPct,
  opportunityId,
  opportunityTitle,
  managerApproved,
  managerApprovedByName,
  approvingManager,
  shareToken,
  saving,
  toast,
  error,
  onBack,
  onCopyShareLink,
  onToggleManagerApprove,
  onSave,
}: QuoteHeaderBarProps) {
  return (
    <>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-[#112240]">
              {isEdit ? `Presupuesto ${numero}` : 'Nuevo Presupuesto'}
            </h1>
            <p className="text-xs text-slate-500">
              {isPrivileged
                ? `Recargo de referencia activo: ${defaultReferenceMarkupPct}%`
                : 'Los precios de referencia ya incluyen el margen base de distribuidor.'}
            </p>
            {opportunityId && (
              <Link
                to={`/pipeline?open=${opportunityId}`}
                className="mt-1 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-700 hover:bg-sky-100"
              >
                Vinculado a oportunidad
                {opportunityTitle ? `: ${opportunityTitle}` : ` #${opportunityId}`}
              </Link>
            )}
            {isEdit && managerApproved && (
              <span className="mt-1 ml-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Autorizado{managerApprovedByName ? ` por ${managerApprovedByName}` : ''}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {shareToken && (
            <>
              <button
                onClick={onCopyShareLink}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <CopyCheck className="h-4 w-4 text-emerald-600" />
                Copiar link
              </button>
              <a
                href={`/p/${shareToken}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-4 w-4 text-[#00a3e0]" />
                Vista Cliente / PDF
              </a>
            </>
          )}
          {isEdit && isPrivileged && (
            <button
              type="button"
              disabled={approvingManager}
              onClick={onToggleManagerApprove}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                managerApproved
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-slate-300 bg-white text-[#112240] hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              {managerApproved ? 'Revocar autorización' : 'Autorizar Presupuesto'}
            </button>
          )}
          <button
            onClick={onSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#112240] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a335d] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}
    </>
  );
}
