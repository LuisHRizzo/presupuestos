import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Flag, Layers, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api';
import { TASK_STATUS_META } from '../lib/format';
import type {
  GanttTemplateKey,
  ProjectDetail,
  ProjectPhase,
  ProjectTask,
  Role,
  TaskStatus,
} from '../types';

interface Props {
  project: ProjectDetail;
  team: { id: number; nombre: string; role: Role }[];
  isPrivileged: boolean;
  onReload: () => Promise<void>;
}

interface GanttRow {
  type: 'phase' | 'task';
  key: string;
  phase?: ProjectPhase;
  task?: ProjectTask;
}

const ROW_HEIGHT = 40;
const DAY_MS = 24 * 60 * 60 * 1000;

function parseUtcDayMs(iso: string): number {
  const ymd = iso.slice(0, 10);
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 12, 0, 0);
}

function todayUtcMs(): number {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
}

function formatUtcYmd(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function diffDays(aMs: number, bMs: number): number {
  return Math.round((aMs - bMs) / DAY_MS);
}

const BAR_COLORS: Record<TaskStatus, { bg: string; fill: string }> = {
  PENDIENTE:   { bg: 'bg-slate-400',   fill: 'bg-slate-600' },
  EN_PROGRESO: { bg: 'bg-sky-400',     fill: 'bg-sky-600' },
  BLOQUEADA:   { bg: 'bg-rose-400',    fill: 'bg-rose-600' },
  COMPLETADA:  { bg: 'bg-emerald-400', fill: 'bg-emerald-600' },
};

const TEMPLATE_OPTIONS: { key: GanttTemplateKey; label: string; desc: string }[] = [
  {
    key: 'CCTV_ESTANDAR',
    label: 'Instalación CCTV Estándar',
    desc: '4 fases, 7 tareas encadenadas (14 días est.)',
  },
  {
    key: 'CONTROL_ACCESOS',
    label: 'Control de Accesos',
    desc: '3 fases, 5 tareas encadenadas (11 días est.)',
  },
  {
    key: 'DOMOTICA',
    label: 'Proyecto de Domótica',
    desc: '3 fases, 5 tareas encadenadas (15 días est.)',
  },
];

export function ProjectGanttTab({ project, team, isPrivileged, onReload }: Props) {
  const [zoom, setZoom] = useState<'day' | 'week'>('day');
  const [cascadeDependents, setCascadeDependents] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Modal plantilla
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [templateKey, setTemplateKey] = useState<GanttTemplateKey>('CCTV_ESTANDAR');
  const [templateStart, setTemplateStart] = useState(() =>
    project.startDate ? project.startDate.slice(0, 10) : formatUtcYmd(todayUtcMs()),
  );
  const [applyingTemplate, setApplyingTemplate] = useState(false);

  // Modal editar tarea / fechas
  const [editingTask, setEditingTask] = useState<ProjectTask | null>(null);
  const [editStart, setEditStart] = useState('');
  const [editDue, setEditDue] = useState('');
  const [editDepId, setEditDepId] = useState<number | ''>('');
  const [editAssigneeId, setEditAssigneeId] = useState<number | ''>('');
  const [editStatus, setEditStatus] = useState<TaskStatus>('PENDIENTE');
  const [editProgress, setEditProgress] = useState(0);

  // Estado de drag / resize
  const [dragState, setDragState] = useState<{
    taskId: number;
    mode: 'move' | 'resize';
    startX: number;
    origStartMs: number;
    origEndMs: number;
    deltaDays: number;
  } | null>(null);

  const dayWidth = zoom === 'day' ? 36 : 18;

  // Construir filas agrupadas por fase
  const rows = useMemo<GanttRow[]>(() => {
    const list: GanttRow[] = [];
    for (const ph of project.phases) {
      list.push({ type: 'phase', key: `ph-${ph.id}`, phase: ph });
      for (const t of project.tasks.filter((tk) => tk.phaseId === ph.id)) {
        list.push({ type: 'task', key: `tk-${t.id}`, task: t });
      }
    }
    const unphased = project.tasks.filter((tk) => !tk.phaseId);
    for (const t of unphased) {
      list.push({ type: 'task', key: `tk-${t.id}`, task: t });
    }
    return list;
  }, [project.phases, project.tasks]);

  // Calcular rango temporal del Gantt
  const { minMs, totalDays, days } = useMemo(() => {
    const allDates: number[] = [];
    if (project.startDate) allDates.push(parseUtcDayMs(project.startDate));
    if (project.targetEndDate) allDates.push(parseUtcDayMs(project.targetEndDate));
    for (const ph of project.phases) {
      if (ph.startDate) allDates.push(parseUtcDayMs(ph.startDate));
      if (ph.endDate) allDates.push(parseUtcDayMs(ph.endDate));
    }
    for (const t of project.tasks) {
      if (t.startDate) allDates.push(parseUtcDayMs(t.startDate));
      if (t.dueDate) allDates.push(parseUtcDayMs(t.dueDate));
    }

    const baseMin = allDates.length > 0 ? Math.min(...allDates) : todayUtcMs();
    const baseMax = allDates.length > 0 ? Math.max(...allDates) : baseMin + 21 * DAY_MS;

    const startMs = baseMin - 3 * DAY_MS;
    const endMs = Math.max(baseMax + 7 * DAY_MS, startMs + 24 * DAY_MS);
    const count = Math.max(diffDays(endMs, startMs) + 1, 21);

    const dayList = Array.from({ length: count }, (_, idx) => startMs + idx * DAY_MS);
    return { minMs: startMs, totalDays: count, days: dayList };
  }, [project]);

  const todayOffsetDays = diffDays(todayUtcMs(), minMs);

  const openTaskModal = (task: ProjectTask) => {
    setEditingTask(task);
    const fallbackStart = formatUtcYmd(todayUtcMs());
    const fallbackDue = formatUtcYmd(todayUtcMs() + 2 * DAY_MS);
    setEditStart(task.startDate ? task.startDate.slice(0, 10) : fallbackStart);
    setEditDue(task.dueDate ? task.dueDate.slice(0, 10) : fallbackDue);
    setEditDepId(task.dependsOnTaskId ?? '');
    setEditAssigneeId(task.assigneeId ?? '');
    setEditStatus(task.status);
    setEditProgress(task.progressPct);
  };

  // Listeners globales para drag / resize
  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: MouseEvent) => {
      const deltaPx = e.clientX - dragState.startX;
      const deltaDays = Math.round(deltaPx / dayWidth);
      setDragState((prev) => (prev ? { ...prev, deltaDays } : null));
    };

    const handleUp = async (e: MouseEvent) => {
      const deltaPx = e.clientX - dragState.startX;
      const finalDelta = Math.round(deltaPx / dayWidth);
      const task = project.tasks.find((t) => t.id === dragState.taskId);
      const currentMode = dragState.mode;
      const origStartMs = dragState.origStartMs;
      const origEndMs = dragState.origEndMs;
      setDragState(null);

      if (!task) return;

      // Si casi no se movió, lo tratamos como click para abrir modal
      if (Math.abs(deltaPx) < 4) {
        openTaskModal(task);
        return;
      }

      if (finalDelta === 0) return;

      let newStartMs = origStartMs;
      let newEndMs = origEndMs;

      if (currentMode === 'move') {
        newStartMs = origStartMs + finalDelta * DAY_MS;
        newEndMs = origEndMs + finalDelta * DAY_MS;
      } else {
        newEndMs = Math.max(origStartMs + DAY_MS, origEndMs + finalDelta * DAY_MS);
      }

      setSaving(true);
      setError('');
      try {
        await api.patch(`/api/tasks/${task.id}`, {
          startDate: formatUtcYmd(newStartMs),
          dueDate: formatUtcYmd(newEndMs),
          cascadeDependents,
        });
        await onReload();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error moviendo tarea');
      } finally {
        setSaving(false);
      }
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [dragState, dayWidth, project.tasks, cascadeDependents, onReload]);

  const handleSaveTaskModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask) return;
    setSaving(true);
    setError('');
    try {
      await api.patch(`/api/tasks/${editingTask.id}`, {
        startDate: editStart || null,
        dueDate: editDue || null,
        dependsOnTaskId: editDepId || null,
        assigneeId: editAssigneeId || null,
        status: editStatus,
        progressPct: Number(editProgress),
        cascadeDependents,
      });
      setEditingTask(null);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando tarea');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyingTemplate(true);
    setError('');
    try {
      await api.post(`/api/projects/${project.id}/apply-template`, {
        templateKey,
        startDate: templateStart || undefined,
      });
      setShowTemplateModal(false);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error aplicando plantilla');
    } finally {
      setApplyingTemplate(false);
    }
  };

  // Coordenadas para flechas SVG de dependencias
  const taskCoords = useMemo(() => {
    const map = new Map<
      number,
      { rowIdx: number; leftPx: number; rightPx: number; yPx: number }
    >();
    rows.forEach((row, idx) => {
      if (row.type !== 'task' || !row.task) return;
      const t = row.task;
      if (!t.startDate || !t.dueDate) return;
      const sMs = parseUtcDayMs(t.startDate);
      const eMs = parseUtcDayMs(t.dueDate);
      const leftPx = diffDays(sMs, minMs) * dayWidth;
      const widthPx = Math.max(1, diffDays(eMs, sMs) + 1) * dayWidth;
      map.set(t.id, {
        rowIdx: idx,
        leftPx,
        rightPx: leftPx + widthPx,
        yPx: idx * ROW_HEIGHT + ROW_HEIGHT / 2,
      });
    });
    return map;
  }, [rows, minMs, dayWidth]);

  const timelineWidth = totalDays * dayWidth;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5">
            <button
              type="button"
              onClick={() => setZoom('day')}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${
                zoom === 'day' ? 'bg-[#112240] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Día
            </button>
            <button
              type="button"
              onClick={() => setZoom('week')}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${
                zoom === 'week' ? 'bg-[#112240] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Compacto
            </button>
          </div>

          {isPrivileged && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                checked={cascadeDependents}
                onChange={(e) => setCascadeDependents(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#29A8DC]"
              />
              Auto-desplazar tareas dependientes
            </label>
          )}

          {saving && <span className="text-xs font-medium text-[#29A8DC]">Guardando...</span>}
        </div>

        {isPrivileged && (
          <button
            type="button"
            onClick={() => setShowTemplateModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Aplicar Plantilla de Cronograma
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No hay fases ni tareas cargadas. Podés crear tareas o aplicar una plantilla de cronograma.
        </div>
      ) : (
        <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white">
          {/* Columna izquierda fija con nombres */}
          <div className="w-64 shrink-0 border-r border-slate-200 bg-white">
            <div className="flex h-12 items-center border-b border-slate-200 bg-slate-50 px-3 text-xs font-bold uppercase text-slate-500">
              Fase / Tarea
            </div>
            <div>
              {rows.map((row) =>
                row.type === 'phase' && row.phase ? (
                  <div
                    key={row.key}
                    style={{ height: ROW_HEIGHT }}
                    className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3"
                  >
                    <span className="truncate text-xs font-bold text-[#112240]">
                      {row.phase.name}
                    </span>
                    {row.phase.isMilestone && (
                      <Flag className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    )}
                  </div>
                ) : row.task ? (
                  <div
                    key={row.key}
                    style={{ height: ROW_HEIGHT }}
                    onClick={() => openTaskModal(row.task!)}
                    className="flex cursor-pointer items-center justify-between border-b border-slate-100 px-3 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-[#112240]">
                        {row.task.title}
                      </div>
                      <div className="truncate text-[10px] text-slate-400">
                        {row.task.assignee?.nombre || 'Sin asignar'} · {row.task.progressPct}%
                      </div>
                    </div>
                  </div>
                ) : null,
              )}
            </div>
          </div>

          {/* Área scrollable de timeline */}
          <div className="flex-1 overflow-x-auto">
            <div style={{ width: timelineWidth }} className="relative">
              {/* Header de fechas */}
              <div className="flex h-12 border-b border-slate-200 bg-slate-50">
                {days.map((dMs) => {
                  const d = new Date(dMs);
                  const isWeekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
                  const dayNum = d.getUTCDate();
                  const showMonth = dayNum === 1 || dMs === days[0];
                  return (
                    <div
                      key={dMs}
                      style={{ width: dayWidth }}
                      className={`flex shrink-0 flex-col items-center justify-center border-r border-slate-100 text-[10px] ${
                        isWeekend ? 'bg-slate-100/70 text-slate-400' : 'text-slate-600'
                      }`}
                    >
                      <span className="font-semibold text-[9px] uppercase text-slate-400">
                        {showMonth
                          ? d.toLocaleDateString('es-AR', { month: 'short', timeZone: 'UTC' })
                          : ''}
                      </span>
                      <span className="font-bold">{dayNum}</span>
                    </div>
                  );
                })}
              </div>

              {/* Cuerpo del timeline */}
              <div className="relative" style={{ height: rows.length * ROW_HEIGHT }}>
                {/* Grilla de fondo */}
                <div className="pointer-events-none absolute inset-0 flex">
                  {days.map((dMs) => {
                    const d = new Date(dMs);
                    const isWeekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
                    return (
                      <div
                        key={dMs}
                        style={{ width: dayWidth }}
                        className={`h-full shrink-0 border-r border-slate-100 ${
                          isWeekend ? 'bg-slate-50/70' : ''
                        }`}
                      />
                    );
                  })}
                </div>

                {/* Línea de HOY */}
                {todayOffsetDays >= 0 && todayOffsetDays < totalDays && (
                  <div
                    style={{ left: todayOffsetDays * dayWidth + dayWidth / 2 }}
                    className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-rose-500/70"
                  />
                )}

                {/* Capa SVG de dependencias */}
                <svg
                  width={timelineWidth}
                  height={rows.length * ROW_HEIGHT}
                  className="pointer-events-none absolute inset-0 z-10"
                >
                  <defs>
                    <marker
                      id="gantt-arrow"
                      markerWidth="6"
                      markerHeight="6"
                      refX="5"
                      refY="3"
                      orient="auto"
                    >
                      <path d="M0,0 L6,3 L0,6 Z" fill="#64748b" />
                    </marker>
                  </defs>
                  {project.tasks.map((t) => {
                    if (!t.dependsOnTaskId) return null;
                    const from = taskCoords.get(t.dependsOnTaskId);
                    const to = taskCoords.get(t.id);
                    if (!from || !to) return null;
                    const x1 = from.rightPx;
                    const y1 = from.yPx;
                    const x2 = to.leftPx;
                    const y2 = to.yPx;
                    const midX = x1 + 8;
                    const path =
                      x2 >= x1 + 10
                        ? `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`
                        : `M ${x1} ${y1} L ${x1 + 8} ${y1} L ${x1 + 8} ${(y1 + y2) / 2} L ${x2 - 8} ${(y1 + y2) / 2} L ${x2 - 8} ${y2} L ${x2} ${y2}`;
                    return (
                      <path
                        key={`dep-${t.id}`}
                        d={path}
                        fill="none"
                        stroke="#64748b"
                        strokeWidth="1.5"
                        markerEnd="url(#gantt-arrow)"
                      />
                    );
                  })}
                </svg>

                {/* Filas de Fases y Tareas */}
                {rows.map((row, idx) => {
                  const topPx = idx * ROW_HEIGHT;

                  if (row.type === 'phase' && row.phase) {
                    const ph = row.phase;
                    const phMs = ph.endDate
                      ? parseUtcDayMs(ph.endDate)
                      : ph.startDate
                        ? parseUtcDayMs(ph.startDate)
                        : null;
                    const leftPx = phMs !== null ? diffDays(phMs, minMs) * dayWidth : null;

                    return (
                      <div
                        key={row.key}
                        style={{ top: topPx, height: ROW_HEIGHT }}
                        className="absolute right-0 left-0 border-b border-slate-100 bg-slate-50/40"
                      >
                        {ph.isMilestone && leftPx !== null && (
                          <div
                            style={{ left: leftPx + dayWidth / 2 - 7, top: 13 }}
                            title={`Hito: ${ph.name}`}
                            className="absolute z-20 h-3.5 w-3.5 rotate-45 border border-amber-600 bg-amber-400"
                          />
                        )}
                      </div>
                    );
                  }

                  const t = row.task!;
                  const hasDates = Boolean(t.startDate && t.dueDate);

                  if (!hasDates) {
                    return (
                      <div
                        key={row.key}
                        style={{ top: topPx, height: ROW_HEIGHT }}
                        className="absolute right-0 left-0 flex items-center border-b border-slate-100 px-3"
                      >
                        {isPrivileged ? (
                          <button
                            type="button"
                            onClick={() => openTaskModal(t)}
                            className="inline-flex items-center gap-1 rounded border border-dashed border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-500 hover:border-[#29A8DC] hover:text-[#29A8DC]"
                          >
                            <Calendar className="h-3 w-3" />
                            Programar fechas
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Sin fechas asignadas</span>
                        )}
                      </div>
                    );
                  }

                  let startMs = parseUtcDayMs(t.startDate!);
                  let endMs = parseUtcDayMs(t.dueDate!);
                  if (dragState && dragState.taskId === t.id) {
                    if (dragState.mode === 'move') {
                      startMs += dragState.deltaDays * DAY_MS;
                      endMs += dragState.deltaDays * DAY_MS;
                    } else {
                      endMs = Math.max(startMs + DAY_MS, endMs + dragState.deltaDays * DAY_MS);
                    }
                  }

                  const leftPx = diffDays(startMs, minMs) * dayWidth;
                  const widthPx = Math.max(dayWidth, (diffDays(endMs, startMs) + 1) * dayWidth);
                  const colors = BAR_COLORS[t.status];

                  return (
                    <div
                      key={row.key}
                      style={{ top: topPx, height: ROW_HEIGHT }}
                      className="absolute right-0 left-0 border-b border-slate-100"
                    >
                      <div
                        style={{ left: leftPx, width: widthPx, top: 8, height: 24 }}
                        onMouseDown={(e) => {
                          if (!isPrivileged) {
                            openTaskModal(t);
                            return;
                          }
                          e.stopPropagation();
                          setDragState({
                            taskId: t.id,
                            mode: 'move',
                            startX: e.clientX,
                            origStartMs: parseUtcDayMs(t.startDate!),
                            origEndMs: parseUtcDayMs(t.dueDate!),
                            deltaDays: 0,
                          });
                        }}
                        title={`${t.title} (${t.progressPct}%)`}
                        className={`group absolute z-20 flex items-center overflow-hidden rounded-md ${colors.bg} ${
                          isPrivileged ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                        } shadow-xs select-none`}
                      >
                        <div
                          style={{ width: `${t.progressPct}%` }}
                          className={`h-full ${colors.fill} transition-all`}
                        />
                        <span className="pointer-events-none absolute inset-x-2 truncate text-[10px] font-bold text-white drop-shadow-xs">
                          {t.title}
                        </span>

                        {isPrivileged && (
                          <div
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              setDragState({
                                taskId: t.id,
                                mode: 'resize',
                                startX: e.clientX,
                                origStartMs: parseUtcDayMs(t.startDate!),
                                origEndMs: parseUtcDayMs(t.dueDate!),
                                deltaDays: 0,
                              });
                            }}
                            title="Arrastrar para cambiar duración"
                            className="absolute top-0 right-0 bottom-0 w-2 cursor-ew-resize bg-black/15 opacity-0 transition group-hover:opacity-100"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Aplicar Plantilla */}
      {showTemplateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleApplyTemplate}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#112240]">
                <Layers className="h-4 w-4 text-[#29A8DC]" />
                Aplicar Plantilla de Cronograma
              </h3>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              {TEMPLATE_OPTIONS.map((opt) => (
                <label
                  key={opt.key}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${
                    templateKey === opt.key
                      ? 'border-[#29A8DC] bg-sky-50/50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="templateKey"
                    checked={templateKey === opt.key}
                    onChange={() => setTemplateKey(opt.key)}
                    className="mt-1"
                  />
                  <div>
                    <div className="text-sm font-bold text-[#112240]">{opt.label}</div>
                    <div className="text-xs text-slate-500">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Fecha de inicio del cronograma
              </label>
              <input
                required
                type="date"
                value={templateStart}
                onChange={(e) => setTemplateStart(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={applyingTemplate}
                className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4]"
              >
                {applyingTemplate ? 'Generando...' : 'Generar Cronograma'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Editar Tarea en Gantt */}
      {editingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveTaskModal}
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-[#112240]">{editingTask.title}</h3>
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Inicio</label>
                <input
                  type="date"
                  disabled={!isPrivileged}
                  value={editStart}
                  onChange={(e) => setEditStart(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Fin</label>
                <input
                  type="date"
                  disabled={!isPrivileged}
                  value={editDue}
                  onChange={(e) => setEditDue(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>
            </div>

            {isPrivileged && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Depende de (Fin-a-Inicio)
                  </label>
                  <select
                    value={editDepId}
                    onChange={(e) => setEditDepId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Sin dependencia</option>
                    {project.tasks
                      .filter((tk) => tk.id !== editingTask.id)
                      .map((tk) => (
                        <option key={tk.id} value={tk.id}>
                          {tk.title}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Responsable
                  </label>
                  <select
                    value={editAssigneeId}
                    onChange={(e) =>
                      setEditAssigneeId(e.target.value ? Number(e.target.value) : '')
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Sin asignar</option>
                    {team.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Estado</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as TaskStatus)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  {Object.entries(TASK_STATUS_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Avance (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="5"
                  value={editProgress}
                  onChange={(e) => setEditProgress(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTask(null)}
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
      )}
    </div>
  );
}
