import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  FileText,
  FolderKanban,
  Home,
  Kanban,
  Landmark,
  PlusCircle,
  Users,
  Package,
  Layers,
  Upload,
  Settings,
  ShieldCheck,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ROLE_META } from '../lib/format';
import { IotekLogo } from './IotekLogo';

export function Layout() {
  const { user, config, isPrivileged, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const navSections = [
    {
      title: 'Inicio',
      items: [{ to: '/', label: 'Mi Día', icon: Home, show: true }],
    },
    {
      title: 'Comercial',
      items: [
        { to: '/pipeline', label: 'Embudo CRM', icon: Kanban, show: true },
        { to: '/quotes', label: 'Presupuestos', icon: FileText, show: true },
        { to: '/quotes/new', label: 'Nuevo Presupuesto', icon: PlusCircle, show: true },
        { to: '/clients', label: 'Clientes', icon: Users, show: true },
      ],
    },
    {
      title: 'Operaciones',
      items: [{ to: '/projects', label: 'Proyectos & Gantt', icon: FolderKanban, show: true }],
    },
    {
      title: 'Finanzas',
      items: [{ to: '/finance', label: 'Contabilidad', icon: Landmark, show: isPrivileged }],
    },
    {
      title: 'Catálogo & Base',
      items: [
        { to: '/catalog', label: 'Catálogo', icon: Package, show: true },
        { to: '/services-kits', label: 'Servicios & Kits', icon: Layers, show: true },
        { to: '/import', label: 'Importar Excel', icon: Upload, show: isPrivileged },
        { to: '/audit', label: 'Auditoría', icon: ShieldCheck, show: isPrivileged },
        { to: '/settings', label: 'Configuración', icon: Settings, show: isPrivileged },
      ],
    },
  ]
    .map((sec) => ({ ...sec, items: sec.items.filter((i) => i.show) }))
    .filter((sec) => sec.items.length > 0);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const roleMeta = user ? ROLE_META[user.role] : null;

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-[#071A2B] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div>
          <IotekLogo variant="horizontal-cian" />
          <div className="font-mono-label mt-1.5 text-[10px] uppercase tracking-widest text-[#29A8DC]">
            CRM & Cotizador
          </div>
        </div>
        <button
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1 text-slate-300 hover:bg-white/10 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {navSections.map((sec) => (
          <div key={sec.title} className="space-y-1">
            <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {sec.title}
            </div>
            {sec.items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-[#29A8DC] text-white shadow-sm'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4">
        {user && (
          <div className="mb-3 rounded-lg bg-white/5 p-3">
            <div className="truncate text-sm font-semibold">{user.nombre}</div>
            <div className="truncate text-xs text-slate-300">{user.email}</div>
            {roleMeta && (
              <span className="mt-2 inline-block rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium text-sky-200">
                {roleMeta.label}
              </span>
            )}
          </div>
        )}
        <button
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
        >
          <LogOut className="h-4 w-4" />
          Cerrar sesión
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F3F6F8]">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw]">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold text-[#112240]">
            {config?.companyName || 'IOTEC / 01Infinito'}
          </span>
          <div className="w-9" />
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
