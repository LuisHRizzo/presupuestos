import { Copy, Download, FileText, Sparkles } from 'lucide-react';
import type { ProposalData } from '../../types';

interface QuoteProposalSectionProps {
  aiAvailable: boolean;
  generatingOffer: boolean;
  buildingTemplate: boolean;
  projectDescription: string;
  onChangeProjectDescription: (v: string) => void;
  solution: string;
  onChangeSolution: (v: string) => void;
  scope: string;
  onChangeScope: (v: string) => void;
  outOfScope: string;
  onChangeOutOfScope: (v: string) => void;
  offerLetter: string;
  onChangeOfferLetter: (v: string) => void;
  proposalData: ProposalData | null;
  onUpdateProposalField: (field: keyof ProposalData, value: string) => void;
  onGenerateOfferLetter: () => void;
  onBuildProposalTemplate: () => void;
  onDownloadDoc: () => void;
  onCopyOfferLetter: () => void;
}

const CONDITION_FIELDS: Array<{
  key: keyof ProposalData;
  label: string;
  rows: number;
}> = [
  {
    key: 'condicion1Definiciones',
    label: 'Condición Primera: Definiciones y Antecedentes',
    rows: 4,
  },
  { key: 'condicion2Objeto', label: 'Condición Segunda: Objeto de la Oferta', rows: 4 },
  { key: 'condicion3Opcionales', label: 'Condición Tercera: Alcances Opcionales', rows: 3 },
  {
    key: 'condicion4Declaraciones',
    label: 'Condición Cuarta: Declaraciones de la Oferente',
    rows: 3,
  },
  {
    key: 'condicion5RequisitosCliente',
    label: 'Condición Quinta: Facilidades a Cargo del Cliente',
    rows: 4,
  },
  {
    key: 'condicion6PlazosModalidad',
    label: 'Condición Sexta: Plazos y Modalidad de Ejecución',
    rows: 4,
  },
  {
    key: 'condicion7NotaEconomica',
    label: 'Condición Séptima: Nota del Cuadro Económico',
    rows: 3,
  },
  {
    key: 'condicion8FacturacionPago',
    label: 'Condición Octava: Facturación, Pago y Validez',
    rows: 3,
  },
];

export function QuoteProposalSection({
  aiAvailable,
  generatingOffer,
  buildingTemplate,
  projectDescription,
  onChangeProjectDescription,
  solution,
  onChangeSolution,
  scope,
  onChangeScope,
  outOfScope,
  onChangeOutOfScope,
  offerLetter,
  onChangeOfferLetter,
  proposalData,
  onUpdateProposalField,
  onGenerateOfferLetter,
  onBuildProposalTemplate,
  onDownloadDoc,
  onCopyOfferLetter,
}: QuoteProposalSectionProps) {
  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-bold text-[#071A2B]">
            Esqueleto de Propuesta Técnica y Comercial (Carta Oferta)
          </h2>
          <p className="text-xs text-[#5F717E]">
            Completá los datos técnicos y cargá la plantilla oficial de IOTEK SOLUCIONES S.A. para
            editar cada condición antes de imprimir.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onGenerateOfferLetter}
            disabled={generatingOffer || !aiAvailable}
            title={
              aiAvailable
                ? 'Generar Carta de Oferta comercial con Groq usando los datos del presupuesto'
                : 'Configurá LLM_BASE_URL, LLM_API_KEY y LLM_MODEL en .env'
            }
            className="inline-flex items-center gap-2 rounded-lg bg-[#071A2B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0C3A5E] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 text-[#29A8DC]" />
            {generatingOffer ? 'Generando con IA...' : 'Generar Carta de Oferta con IA'}
          </button>
          <button
            type="button"
            onClick={onBuildProposalTemplate}
            disabled={buildingTemplate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f95c7] disabled:opacity-60"
          >
            <FileText className="h-4 w-4" />
            {buildingTemplate
              ? 'Cargando...'
              : proposalData
                ? 'Regenerar 8 Condiciones'
                : 'Plantilla 8 Condiciones'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Contexto / Necesidad del cliente
          </label>
          <textarea
            rows={3}
            value={projectDescription}
            onChange={(e) => onChangeProjectDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Solución técnica propuesta
          </label>
          <textarea
            rows={3}
            value={solution}
            onChange={(e) => onChangeSolution(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Alcances (qué incluye)
          </label>
          <textarea
            rows={3}
            value={scope}
            onChange={(e) => onChangeScope(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Fuera de alcances / Opcionales
          </label>
          <textarea
            rows={3}
            value={outOfScope}
            onChange={(e) => onChangeOutOfScope(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
          />
        </div>
      </div>

      <div className="space-y-2 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-bold uppercase tracking-wide text-[#0C3A5E]">
            Carta de Oferta (Markdown / Texto editable — se guarda en el presupuesto)
          </label>
          <div className="flex flex-wrap gap-2">
            {offerLetter.trim() && (
              <>
                <button
                  type="button"
                  onClick={onCopyOfferLetter}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" /> Copiar texto
                </button>
                <button
                  type="button"
                  onClick={onDownloadDoc}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0C3A5E] bg-white px-3 py-1.5 text-xs font-semibold text-[#0C3A5E] hover:bg-[#F3F6F8]"
                >
                  <Download className="h-3.5 w-3.5 text-[#29A8DC]" /> Descargar .doc (Word)
                </button>
              </>
            )}
          </div>
        </div>
        <textarea
          rows={10}
          value={offerLetter}
          onChange={(e) => onChangeOfferLetter(e.target.value)}
          placeholder="Presioná 'Generar Carta de Oferta con IA' para redactarla a partir de los objetivos, alcances e ítems cargados, o escribila manualmente..."
          className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs leading-relaxed outline-none focus:border-[#29A8DC]"
        />
      </div>

      {proposalData && (
        <div className="space-y-4 border-t border-slate-200 pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                Título de la Carta Oferta
              </label>
              <input
                type="text"
                value={proposalData.tituloCarta}
                onChange={(e) => onUpdateProposalField('tituloCarta', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                Lugar y Fecha
              </label>
              <input
                type="text"
                value={proposalData.lugarFecha}
                onChange={(e) => onUpdateProposalField('lugarFecha', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
              Introducción Formal
            </label>
            <textarea
              rows={3}
              value={proposalData.introduccion}
              onChange={(e) => onUpdateProposalField('introduccion', e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {CONDITION_FIELDS.map((field) => (
              <div key={field.key}>
                <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                  {field.label}
                </label>
                <textarea
                  rows={field.rows}
                  value={proposalData[field.key]}
                  onChange={(e) => onUpdateProposalField(field.key, e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
