import { Sparkles } from 'lucide-react';
import type { SaleMode } from '../../types';

interface QuoteBudgetSectionProps {
  aiAvailable: boolean;
  generatingBudget: boolean;
  modalidad: SaleMode;
  projectDescription: string;
  onChangeProjectDescription: (v: string) => void;
  objectives: string;
  onChangeObjectives: (v: string) => void;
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
  onGenerateBudgetContent: () => void;
}

export function QuoteBudgetSection({
  aiAvailable,
  generatingBudget,
  modalidad,
  projectDescription,
  onChangeProjectDescription,
  objectives,
  onChangeObjectives,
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
  onGenerateBudgetContent,
}: QuoteBudgetSectionProps) {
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
            Completá el resumen, objetivos y alcances, o usá la IA para redactarlos a partir de los
            ítems cargados.
          </p>
        </div>
        <button
          type="button"
          onClick={onGenerateBudgetContent}
          disabled={generatingBudget || !aiAvailable}
          title={
            aiAvailable
              ? 'Redactar Resumen, Objetivos, Alcances y Fuera de Alcances con IA'
              : 'Configurá LLM_BASE_URL, LLM_API_KEY y LLM_MODEL en .env'
          }
          className="inline-flex items-center gap-2 rounded-lg bg-[#071A2B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0C3A5E] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4 text-[#29A8DC]" />
          {generatingBudget ? 'Redactando con IA...' : 'Redactar contenido con IA'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Resumen del proyecto
          </label>
          <textarea
            rows={4}
            value={projectDescription}
            onChange={(e) => onChangeProjectDescription(e.target.value)}
            placeholder="Breve descripción de la necesidad del cliente y el enfoque técnico propuesto..."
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
            <label className="mb-1 block text-xs font-semibold text-slate-600">Válido hasta</label>
            <input
              type="date"
              value={validUntil}
              onChange={(e) => onChangeValidUntil(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#29A8DC]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Forma de pago</label>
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
    </div>
  );
}
