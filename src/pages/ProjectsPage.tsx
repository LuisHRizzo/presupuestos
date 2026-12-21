import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckSquare, DollarSign, FolderKanban, Plus, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LaunchProjectWizardModal } from '../components/wizards/LaunchProjectWizardModal';
import { ProjectsListTab } from '../components/projectsPage/ProjectsListTab';
import { ProjectsMyTasksTab } from '../components/projectsPage/ProjectsMyTasksTab';
import { ProjectsResourceLoadTab } from '../components/projectsPage/ProjectsResourceLoadTab';
import { ProjectsCommissionsTab } from '../components/projectsPage/ProjectsCommissionsTab';

type ProjectsTab = 'projects' | 'tasks' | 'load' | 'commissions';

export function ProjectsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAdmin, isPrivileged } = useAuth();

  const [tab, setTab] = useState<ProjectsTab>(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab === 'commissions') return 'commissions';
    return user?.role === 'INSTALADOR' ? 'tasks' : 'projects';
  });

  const [showLaunchWizard, setShowLaunchWizard] = useState(false);
  const [error, setError] = useState('');

  const selectTab = (next: ProjectsTab) => {
    setError('');
    setTab(next);
    if (next === 'commissions') {
      setSearchParams({ tab: 'commissions' });
    } else {
      setSearchParams({});
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#112240]">Proyectos & Tareas</h1>
          <p className="text-sm text-slate-500">
            Ejecución de obras, control de materiales, avances y horas del equipo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => selectTab('projects')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                tab === 'projects' ? 'bg-[#112240] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <FolderKanban className="h-3.5 w-3.5" />
              Proyectos
            </button>
            <button
              type="button"
              onClick={() => selectTab('tasks')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                tab === 'tasks' ? 'bg-[#112240] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              Mis Tareas
            </button>
            {isPrivileged && (
              <button
                type="button"
                onClick={() => selectTab('load')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  tab === 'load' ? 'bg-[#112240] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Carga del Equipo
              </button>
            )}
            <button
              type="button"
              onClick={() => selectTab('commissions')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                tab === 'commissions'
                  ? 'bg-[#112240] text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <DollarSign className="h-3.5 w-3.5" />
              {isAdmin ? 'Comisiones' : 'Mis Comisiones'}
            </button>
          </div>

          {isPrivileged && (
            <button
              type="button"
              onClick={() => setShowLaunchWizard(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#2295c4]"
            >
              <Plus className="h-4 w-4" />
              Nuevo Proyecto
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {tab === 'projects' && <ProjectsListTab isPrivileged={isPrivileged} onError={setError} />}

      {tab === 'tasks' && <ProjectsMyTasksTab isPrivileged={isPrivileged} onError={setError} />}

      {tab === 'load' && isPrivileged && <ProjectsResourceLoadTab onError={setError} />}

      {tab === 'commissions' && <ProjectsCommissionsTab isAdmin={isAdmin} onError={setError} />}

      <LaunchProjectWizardModal
        open={showLaunchWizard}
        onClose={() => setShowLaunchWizard(false)}
      />
    </div>
  );
}
