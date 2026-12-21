import { Calendar, Flag } from 'lucide-react';
import type { ProjectDetail, ProjectTask } from '../../types';
import {
  BAR_COLORS,
  DAY_MS,
  type GanttDragState,
  type GanttRow,
  ROW_HEIGHT,
  diffDays,
  parseUtcDayMs,
} from './ganttUtils';

interface GanttTimelineGridProps {
  project: ProjectDetail;
  rows: GanttRow[];
  days: number[];
  minMs: number;
  totalDays: number;
  dayWidth: number;
  todayOffsetDays: number;
  isPrivileged: boolean;
  dragState: GanttDragState | null;
  taskCoords: Map<number, { rowIdx: number; leftPx: number; rightPx: number; yPx: number }>;
  onOpenTask: (task: ProjectTask) => void;
  onStartDrag: (state: GanttDragState) => void;
}

export function GanttTimelineGrid({
  project,
  rows,
  days,
  minMs,
  totalDays,
  dayWidth,
  todayOffsetDays,
  isPrivileged,
  dragState,
  taskCoords,
  onOpenTask,
  onStartDrag,
}: GanttTimelineGridProps) {
  const timelineWidth = totalDays * dayWidth;

  return (
    <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white">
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
                <span className="truncate text-xs font-bold text-[#112240]">{row.phase.name}</span>
                {row.phase.isMilestone && <Flag className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
              </div>
            ) : row.task ? (
              <div
                key={row.key}
                style={{ height: ROW_HEIGHT }}
                onClick={() => onOpenTask(row.task!)}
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

      <div className="flex-1 overflow-x-auto">
        <div style={{ width: timelineWidth }} className="relative">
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
                  <span className="text-[9px] font-semibold uppercase text-slate-400">
                    {showMonth
                      ? d.toLocaleDateString('es-AR', { month: 'short', timeZone: 'UTC' })
                      : ''}
                  </span>
                  <span className="font-bold">{dayNum}</span>
                </div>
              );
            })}
          </div>

          <div className="relative" style={{ height: rows.length * ROW_HEIGHT }}>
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

            {todayOffsetDays >= 0 && todayOffsetDays < totalDays && (
              <div
                style={{ left: todayOffsetDays * dayWidth + dayWidth / 2 }}
                className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-rose-500/70"
              />
            )}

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
                        onClick={() => onOpenTask(t)}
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
                        onOpenTask(t);
                        return;
                      }
                      e.stopPropagation();
                      onStartDrag({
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
                          onStartDrag({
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
  );
}
