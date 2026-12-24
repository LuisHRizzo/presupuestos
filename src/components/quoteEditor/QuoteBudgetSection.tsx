import { useState } from 'react';
import { Download, Eye, Pencil, Sparkles } from 'lucide-react';
import { PublicBudgetView } from '../publicQuote/PublicBudgetView';
import type { PublicQuote, SaleMode } from '../../types';

interface QuoteBudgetSectionProps {
  aiAvailable: boolean;
  generatingBudget: boolean;
  modalidad: SaleMode;
  projectDescription: string;
  onChangeProjectDescription: (v: string) => void;
  objectives: string;
  onChangeObjectives: (v: string) => void;
  solution: string;
  onChangeSolution: (v: string) => void;
  scope: string;
  onChangeScope: (v: string) => void;
  outOfScope: string;
  onChangeOutOfScope: (v: string) => void;
  validUntil: string;
  onChangeValidUntil: (v: string) => void;
  paymentTerms: string;
  onChangePaymentTerms: (v: string) => void;
  deliveryTime: string;
  onChangeDeliveryTime: (v: string) => void;
  warrantyTerms: string;
  onChangeWarrantyTerms: (v: string) => void;
  notes: string;
  onChangeNotes: (v: string) => void;
  hasMultiGroups: boolean;
  optionGroups: string[];
  combineOptionTotals: boolean;
  onChangeCombineOptionTotals: (v: boolean) => void;
  selectedOptionGroup: string;
  onChangeSelectedOptionGroup: (v: string) => void;
  previewQuote: PublicQuote;
  onGenerateBudgetContent: () => void;
  onDownloadBudgetDoc: () => void;
}

export function QuoteBudgetSection({
  aiAvailable,
  generatingBudget,
  modalidad,
  projectDescription,
  onChangeProjectDescription,
  objectives,
  onChangeObjectives,
  solution,
  onChangeSolution,
  scope,
  onChangeScope,
  outOfScope,
  onChangeOutOfScope,
  validUntil,
  onChangeValidUntil,
  paymentTerms,
  onChangePaymentTerms,
  deliveryTime,
  onChangeDeliveryTime,
  warrantyTerms,
  onChangeWarrantyTerms,
  notes,
  onChangeNotes,
  hasMultiGroups,
  optionGroups,
  combineOptionTotals,
  onChangeCombineOptionTotals,
  selectedOptionGroup,
  onChangeSelectedOptionGroup,
  previewQuote,
  onGenerateBudgetContent,
  onDownloadBudgetDoc,
}: QuoteBudgetSectionProps) {
  const [showPreview, setShowPreview] = useState(false);

  const warrantyPlaceholder =
    modalidad === 'VENTA_RAPIDA'
      ? 'Garantía oficial del fabricante sobre equipamiento. Sin soporte integral en obra.'
      : 'Metodología IOTEK: garantía integral de instalación, configuración y soporte técnico.';

  return (
    <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-bold text-[#071A2B]">
            Contenido y Condiciones del Presupuesto
          </h2>
          <p className="text-xs text-[#5F717E]">
            Redactá con IA o editá manualmente qué se va a hacer, alcances y condiciones antes de
            entregar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onGenerateBudgetContent}
            disabled={generatingBudget || !aiAvailable}
            title={
              aiAvailable
                ? 'Redactar Resumen, Objetivos, Solución Propuesta, Alcances y Fuera de Alcances con IA'
                : 'Configurá LLM_BASE_URL, LLM_API_KEY y LLM_MODEL en .env'
            }
            className="inline-flex items-center gap-2 rounded-lg bg-[#071A2B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0C3A5E] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 text-[#29A8DC]" />
            {generatingBudget ? 'Redactando con IA...' : 'Redactar propuesta con IA'}
          </button>
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0C3A5E] hover:bg-slate-50"
          >
            {showPreview ? (
              <>
                <Pencil className="h-3.5 w-3.5" /> Volver a editar
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5 text-[#29A8DC]" /> Vista previa
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onDownloadBudgetDoc}
            disabled={previewQuote.items.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#0C3A5E] bg-white px-3.5 py-2 text-xs font-semibold text-[#0C3A5E] hover:bg-[#F3F6F8] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-[#29A8DC]" /> Descargar .doc
          </button>
        </div>
      </div>

      {hasMultiGroups && (
        <div className="space-y-2 rounded-lg border border-[#29A8DC]/40 bg-sky-50/60 px-3.5 py-2.5 text-xs font-medium text-[#0C3A5E]">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={combineOptionTotals}
              onChange={(e) => onChangeCombineOptionTotals(e.target.checked)}
            />
            Sumar todos los grupos en un Total General (activá solo si son etapas acumulables;
            desactivado = alternativas excluyentes para que el cliente elija una)
          </label>
          {!combineOptionTotals && (
            <div className="flex flex-col gap-1.5 border-t border-[#29A8DC]/20 pt-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="font-semibold">
                Opción elegida por el cliente (para proyecto y comisiones):
              </span>
              <select
                value={selectedOptionGroup}
                onChange={(e) => onChangeSelectedOptionGroup(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#071A2B] outline-none focus:border-[#29A8DC]"
              >
                <option value="">Sin definir todavía</option>
                {optionGroups.map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {showPreview ? (
        <div className="rounded-xl border border-slate-200 bg-[#F3F6F8] p-4">
          <PublicBudgetView quote={previewQuote} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Resumen del proyecto
              </label>
              <textarea
                rows={4}
                value={projectDescription}
                onChange={(e) => onChangeProjectDescription(e.target.value)}
                placeholder="Breve descripción de la necesidad del cliente y el valor que aporta la solución..."
                className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Objetivos</label>
              <textarea
                rows={4}
                value={objectives}
                onChange={(e) => onChangeObjectives(e.target.value)}
                placeholder="- Mejorar la cobertura de seguridad perimetral&#10;- Centralizar el monitoreo en red local..."
                className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
              Qué vamos a hacer — Solución propuesta (soporta subtítulos con ### y viñetas con -)
            </label>
            <textarea
              rows={7}
              value={solution}
              onChange={(e) => onChangeSolution(e.target.value)}
              placeholder="### Opción A — Solución Estándar&#10;- Explicación clara de qué incluye y cómo resuelve la necesidad...&#10;&#10;### Opción B — Solución Avanzada&#10;- Qué diferencia aporta frente a la Opción A..."
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm leading-relaxed outline-none focus:border-[#29A8DC]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Alcances (qué incluye)
              </label>
              <textarea
                rows={4}
                value={scope}
                onChange={(e) => onChangeScope(e.target.value)}
                placeholder="- Provisión de equipamiento detallado&#10;- Instalación, configuración y pruebas..."
                className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Fuera de alcances / Exclusiones
              </label>
              <textarea
                rows={4}
                value={outOfScope}
                onChange={(e) => onChangeOutOfScope(e.target.value)}
                placeholder="- Obra civil o canalizaciones no especificadas&#10;- Provisión de energía 220V en puntos finales..."
                className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-[#0C3A5E]">
              Condiciones Comerciales
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Válido hasta
                </label>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => onChangeValidUntil(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#29A8DC]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Forma de pago
                </label>
                <input
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => onChangePaymentTerms(e.target.value)}
                  placeholder="Ej. 50% anticipo / 50% contra entrega"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#29A8DC]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Plazo de entrega / obra
                </label>
                <input
                  type="text"
                  value={deliveryTime}
                  onChange={(e) => onChangeDeliveryTime(e.target.value)}
                  placeholder="Ej. 7 a 10 días hábiles"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#29A8DC]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Garantía y soporte
                </label>
                <input
                  type="text"
                  value={warrantyTerms}
                  onChange={(e) => onChangeWarrantyTerms(e.target.value)}
                  placeholder={warrantyPlaceholder}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#29A8DC]"
                />
              </div>
            </div>
            <div className="mt-3">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Observaciones adicionales
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => onChangeNotes(e.target.value)}
                placeholder="Notas aclaratorias visibles en el presupuesto..."
                className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
