import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';

const STEPS = [
  { num: 1, label: 'Lead' },
  { num: 2, label: 'Presupuesto' },
  { num: 3, label: 'Orden de Compra' },
  { num: 4, label: 'Obra & Gantt' },
  { num: 5, label: 'Facturación' },
] as const;

interface Props {
  currentStep: 1 | 2 | 3 | 4 | 5;
  nextActionLabel?: string;
  nextActionHint?: string;
  onNextAction?: () => void;
  nextActionTo?: string;
}

export function LifecycleStepper({
  currentStep,
  nextActionLabel,
  nextActionHint,
  onNextAction,
  nextActionTo,
}: Props) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
        {STEPS.map((st, idx) => {
          const done = st.num < currentStep;
          const active = st.num === currentStep;
          return (
            <React.Fragment key={st.num}>
              <div className="flex shrink-0 items-center gap-2">
                <div
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                    done
                      ? 'bg-emerald-600 text-white'
                      : active
                        ? 'bg-[#29A8DC] text-white ring-4 ring-sky-100'
                        : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : st.num}
                </div>
                <span
                  className={`text-xs font-semibold ${
                    done
                      ? 'text-emerald-700'
                      : active
                        ? 'text-[#112240]'
                        : 'text-slate-400'
                  }`}
                >
                  {st.label}
                </span>
              </div>
              {idx < STEPS.length - 1 && (
                <div
                  className={`h-0.5 min-w-[20px] flex-1 ${
                    done ? 'bg-emerald-400' : 'bg-slate-200'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {nextActionLabel && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="text-xs text-slate-600">
            <span className="font-semibold text-[#112240]">Siguiente paso sugerido: </span>
            {nextActionHint || nextActionLabel}
          </div>

          {nextActionTo ? (
            <Link
              to={nextActionTo}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
            >
              {nextActionLabel}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            onNextAction && (
              <button
                type="button"
                onClick={onNextAction}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
              >
                {nextActionLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
