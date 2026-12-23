import {
  CalendarRange,
  DollarSign,
  Landmark,
  Layers,
  Package,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import type { ProjectDetail } from '../../types';

export type ProjectDetailTab =
  'tasks' | 'gantt' | 'materials' | 'finance' | 'commissions' | 'audit' | 'config';

interface ProjectTabsBarProps {
  project: ProjectDetail;
  activeTab: ProjectDetailTab;
  isPrivileged: boolean;
  onSelectTab: (tab: ProjectDetailTab) => void;
}

export function ProjectTabsBar({
  project,
  activeTab,
  isPrivileged,
  onSelectTab,
}: ProjectTabsBarProps) {
  const tabClass = (key: ProjectDetailTab) =>
    `inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
      activeTab === key
        ? 'border-[#29A8DC] text-[#112240]'
        : 'border-transparent text-slate-500 hover:text-[#112240]'
    }`;

  return (
    <div className="flex gap-2 border-b border-slate-200">
      <button type="button" onClick={() => onSelectTab('tasks')} className={tabClass('tasks')}>
        <Layers className="h-4 w-4" />
        Fases y Tareas ({project.tasks.length})
      </button>
      <button type="button" onClick={() => onSelectTab('gantt')} className={tabClass('gantt')}>
        <CalendarRange className="h-4 w-4" />
        Gantt
      </button>
      <button
        type="button"
        onClick={() => onSelectTab('materials')}
        className={tabClass('materials')}
      >
        <Package className="h-4 w-4" />
        Materiales ({project.materials.length})
      </button>
      {isPrivileged && (
        <button
          type="button"
          onClick={() => onSelectTab('finance')}
          className={tabClass('finance')}
        >
          <Landmark className="h-4 w-4" />
          Contabilidad y Abonos
        </button>
      )}
      {isPrivileged && (
        <button
          type="button"
          onClick={() => onSelectTab('commissions')}
          className={tabClass('commissions')}
        >
          <DollarSign className="h-4 w-4" />
          Equipo y Comisiones
        </button>
      )}
      {isPrivileged && (
        <button type="button" onClick={() => onSelectTab('audit')} className={tabClass('audit')}>
          <ShieldCheck className="h-4 w-4" />
          Historial
        </button>
      )}
      {isPrivileged && (
        <button type="button" onClick={() => onSelectTab('config')} className={tabClass('config')}>
          <Settings className="h-4 w-4" />
          Alcance y Configuración
        </button>
      )}
    </div>
  );
}
