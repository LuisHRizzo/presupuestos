import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../../lib/api';
import type { SystemConfig } from '../../types';

interface SettingsGeneralTabProps {
  config: SystemConfig | null;
  isAdmin: boolean;
  refreshConfig: () => Promise<void>;
}

export function SettingsGeneralTab({ config, isAdmin, refreshConfig }: SettingsGeneralTabProps) {
  const [referenceMarkupPct, setReferenceMarkupPct] = useState(config?.referenceMarkupPct ?? 30);
  const [defaultUsdRate, setDefaultUsdRate] = useState(config?.defaultUsdRate ?? 1200);
  const [companyName, setCompanyName] = useState(config?.companyName ?? 'IOTEK SOLUCIONES S.A.');
  const [companyTagline, setCompanyTagline] = useState(config?.companyTagline ?? '');
  const [companyCuit, setCompanyCuit] = useState(config?.companyCuit ?? '30-71830403-9');
  const [companyAddress, setCompanyAddress] = useState(config?.companyAddress ?? '');
  const [quoteValidityDays, setQuoteValidityDays] = useState(config?.quoteValidityDays ?? 30);
  const [priceStaleDays, setPriceStaleDays] = useState(config?.priceStaleDays ?? 60);
  const [offerLetterSystemPrompt, setOfferLetterSystemPrompt] = useState(
    config?.offerLetterSystemPrompt ?? config?.defaultOfferLetterPrompt ?? '',
  );
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (config) {
      setReferenceMarkupPct(config.referenceMarkupPct ?? 30);
      setDefaultUsdRate(config.defaultUsdRate);
      setCompanyName(config.companyName);
      setCompanyTagline(config.companyTagline);
      setCompanyCuit(config.companyCuit ?? '30-71830403-9');
      setCompanyAddress(config.companyAddress ?? '');
      setQuoteValidityDays(config.quoteValidityDays);
      setPriceStaleDays(config.priceStaleDays ?? 60);
      setOfferLetterSystemPrompt(
        config.offerLetterSystemPrompt ?? config.defaultOfferLetterPrompt ?? '',
      );
    }
  }, [config]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.put<SystemConfig>('/api/config', {
      referenceMarkupPct,
      defaultUsdRate,
      companyName,
      companyTagline,
      companyCuit,
      companyAddress,
      quoteValidityDays,
      priceStaleDays,
      ...(isAdmin ? { offerLetterSystemPrompt: offerLetterSystemPrompt.trim() || null } : {}),
    });
    await refreshConfig();
    setSavedMsg('Configuración actualizada correctamente.');
    setTimeout(() => setSavedMsg(''), 3000);
  };

  return (
    <form
      onSubmit={handleSaveConfig}
      className="max-w-2xl space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      {savedMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {savedMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Recargo Temporal de Referencia (%) — Oculto al Instalador
          </label>
          <input
            type="number"
            min="0"
            max="300"
            step="0.5"
            value={referenceMarkupPct}
            onChange={(e) => setReferenceMarkupPct(parseFloat(e.target.value) || 0)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-purple-800"
          />
          <p className="mt-1 text-[11px] text-slate-400">
            Se suma sobre el costo base para generar el precio de referencia que ven los vendedores.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Tipo de cambio USD default (ARS)
          </label>
          <input
            type="number"
            min="1"
            step="0.01"
            value={defaultUsdRate}
            onChange={(e) => setDefaultUsdRate(parseFloat(e.target.value) || 1)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Nombre de Empresa
          </label>
          <input
            type="text"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Validez de presupuestos (días)
          </label>
          <input
            type="number"
            min="1"
            max="365"
            value={quoteValidityDays}
            onChange={(e) => setQuoteValidityDays(parseInt(e.target.value, 10) || 30)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Alerta de precio desactualizado (días)
          </label>
          <input
            type="number"
            min="1"
            max="3650"
            value={priceStaleDays}
            onChange={(e) => setPriceStaleDays(parseInt(e.target.value, 10) || 60)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <p className="mt-1 text-[11px] text-slate-400">
            Por defecto 60 días (2 meses). Marca productos con precio antiguo.
          </p>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-600">
          Bajada / Tagline comercial
        </label>
        <input
          type="text"
          value={companyTagline}
          onChange={(e) => setCompanyTagline(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">CUIT Empresa</label>
          <input
            type="text"
            value={companyCuit}
            onChange={(e) => setCompanyCuit(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Domicilio Legal</label>
          <input
            type="text"
            value={companyAddress}
            onChange={(e) => setCompanyAddress(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {isAdmin && (
        <div className="space-y-2 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-[#0C3A5E]">
                Prompt Maestro de Carta de Oferta (Reglas ocultas para la IA)
              </label>
              <p className="text-[11px] text-slate-400">
                Define el criterio técnico, estructura y auditoría que sigue la IA al redactar cada
                Carta de Oferta.
              </p>
            </div>
            {config?.defaultOfferLetterPrompt && (
              <button
                type="button"
                onClick={() => setOfferLetterSystemPrompt(config.defaultOfferLetterPrompt || '')}
                className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Restaurar prompt por defecto
              </button>
            )}
          </div>
          <textarea
            rows={12}
            value={offerLetterSystemPrompt}
            onChange={(e) => setOfferLetterSystemPrompt(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs leading-relaxed outline-none focus:border-[#29A8DC]"
          />
        </div>
      )}

      <button
        type="submit"
        className="inline-flex items-center gap-2 rounded-lg bg-[#112240] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a335d]"
      >
        <Save className="h-4 w-4" /> Guardar Configuración
      </button>
    </form>
  );
}
