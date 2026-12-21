import { useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import type { ProjectDetail, ProjectTask, Role } from '../types';
import {
  DAY_MS,
  type GanttDragState,
  type GanttRow,
  ROW_HEIGHT,
  diffDays,
  formatUtcYmd,
  parseUtcDayMs,
  todayUtcMs,
} from './projectGantt/ganttUtils';
import { GanttTemplateModal } from './projectGantt/GanttTemplateModal';
import { GanttEditTaskModal } from './projectGantt/GanttEditTaskModal';
import { GanttTimelineGrid } from './projectGantt/GanttTimelineGrid';

interface Props {
  project: ProjectDetail;
  team: { id: number; nombre: string; role: Role }[];
  isPrivileged: boolean;
  onReload: () => Promise<void>;
}

export function ProjectGanttTab({ project, team, isPrivileged, onReload }: Props) {
  const [zoom, setZoom] = useState<'day' | 'week'>('day');
  const [cascadeDependents, setCascadeDependents] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [editingTask, setEditingTask] = useState<ProjectTask | null>(null);
  const [dragState, setDragState] = useState<GanttDragState | null>(null);

  const dayWidth = zoom === 'day' ? 36 : 18;

  const rows = useMemo<GanttRow[]>(() => {
    const list: GanttRow[] = [];
    for (const ph of project.phases) {
      list.push({ type: 'phase', key: `ph-${ph.id}`, phase: ph });
      for (const t of project.tasks.filter((tk) => tk.phaseId === ph.id)) {
        list.push({ type: 'task', key: `tk-${t.id}`, task: t });
      }
    }
    for (const t of project.tasks.filter((tk) => !tk.phaseId)) {
      list.push({ type: 'task', key: `tk-${t.id}`, task: t });
    }
    return list;
  }, [project.phases, project.tasks]);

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

  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: MouseEvent) => {
      const deltaDays = Math.round((e.clientX - dragState.startX) / dayWidth);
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
      if (Math.abs(deltaPx) < 4) {
        setEditingTask(task);
        return;
      }
      if (finalDelta === 0) return;

      const newStartMs = currentMode === 'move' ? origStartMs + finalDelta * DAY_MS : origStartMs;
      const newEndMs =
        currentMode === 'move'
          ? origEndMs + finalDelta * DAY_MS
          : Math.max(origStartMs + DAY_MS, origEndMs + finalDelta * DAY_MS);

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

  const taskCoords = useMemo(() => {
    const map = new Map<number, { rowIdx: number; leftPx: number; rightPx: number; yPx: number }>();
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

  return (
    <div className="space-y-4">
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
        <GanttTimelineGrid
          project={project}
          rows={rows}
          days={days}
          minMs={minMs}
          totalDays={totalDays}
          dayWidth={dayWidth}
          todayOffsetDays={todayOffsetDays}
          isPrivileged={isPrivileged}
          dragState={dragState}
          taskCoords={taskCoords}
          onOpenTask={setEditingTask}
          onStartDrag={setDragState}
        />
      )}

      <GanttTemplateModal
        open={showTemplateModal}
        projectId={project.id}
        defaultStartDate={project.startDate}
        onClose={() => setShowTemplateModal(false)}
        onApplied={onReload}
        onError={setError}
      />

      <GanttEditTaskModal
        task={editingTask}
        allTasks={project.tasks}
        team={team}
        isPrivileged={isPrivileged}
        cascadeDependents={cascadeDependents}
        onClose={() => setEditingTask(null)}
        onSaved={onReload}
        onError={setError}
      />
    </div>
  );
}
