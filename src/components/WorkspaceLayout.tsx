import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BarChart3,
  FileText,
  Home,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Pause,
  Play,
  Settings,
  Ship,
  X,
} from 'lucide-react';
import type { PageView } from '../types';
import { formatUtcTime } from '../types';

interface WorkspaceLayoutProps {
  activePage: PageView;
  onNavigate: (page: PageView) => void;
  simulationRunning: boolean;
  onToggleSimulation: () => void;
  lastUpdate?: string;
  openAlertsCount?: number;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: PageView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'map', label: 'Live Map', icon: MapIcon },
  { id: 'vessels', label: 'Vessel Registry', icon: Ship },
  { id: 'alerts', label: 'Alerts', icon: AlertTriangle },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function WorkspaceLayout({
  activePage,
  onNavigate,
  simulationRunning,
  onToggleSimulation,
  lastUpdate,
  openAlertsCount = 0,
  children,
}: WorkspaceLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [emblemErr, setEmblemErr] = useState(false);

  const currentItem = NAV_ITEMS.find((item) => item.id === activePage);

  return (
    <div className="min-h-screen bg-[#070D17] text-slate-100 flex">
      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Command Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[248px] shrink-0 border-r border-slate-800/80 bg-[#0A1220] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <button
            type="button"
            onClick={() => {
              onNavigate('landing');
              setMobileOpen(false);
            }}
            className="flex items-center gap-3 text-left cursor-pointer"
          >
            {!emblemErr ? (
              <img
                src="/src/assets/images/ghosttrack_emblem_1797522033565.jpg"
                alt="GhostTrack emblem"
                referrerPolicy="no-referrer"
                onError={() => setEmblemErr(true)}
                className="h-8 w-8 rounded-md object-cover border border-slate-700/80"
              />
            ) : (
              <div className="h-8 w-8 rounded-md bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center text-cyan-400 font-display font-bold text-sm">
                GT
              </div>
            )}
            <span className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap">
              GhostTrack
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </span>
                {item.id === 'alerts' && openAlertsCount > 0 && (
                  <span className="font-mono-tabular text-xs font-semibold text-red-400">
                    {openAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="rounded-md bg-[#0E182B] border border-slate-800/80 p-3">
            <div className="text-xs font-medium text-cyan-300">Demonstration Mode</div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Using deterministic simulated Indian Ocean AIS feeds. Alerts require human
              verification.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onNavigate('landing');
              setMobileOpen(false);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/50 transition-colors cursor-pointer"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Landing Overview</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Workspace Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070D17]/95 backdrop-blur-sm px-4 sm:px-6 py-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden p-2 rounded-md border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="text-slate-400 hidden sm:inline">GhostTrack</span>
                <span className="text-slate-600 hidden sm:inline">/</span>
                <h1 className="font-display text-base sm:text-lg font-semibold text-white truncate">
                  {currentItem?.label ?? 'Command Center'}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <div className="hidden md:flex items-center gap-3 text-xs text-slate-400">
                <span>
                  AIS Feed:{' '}
                  <strong className={simulationRunning ? 'text-emerald-400' : 'text-amber-400'}>
                    {simulationRunning ? 'Simulating' : 'Paused'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  Updated: {lastUpdate ? formatUtcTime(lastUpdate).slice(11, 19) + ' UTC' : '--'}
                </span>
              </div>

              <button
                type="button"
                onClick={onToggleSimulation}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  simulationRunning
                    ? 'border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                    : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                }`}
              >
                {simulationRunning ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pause Sim</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Start Sim</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 overflow-x-hidden">{children}</main>
      </div>
    </div>
  );
}
