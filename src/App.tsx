import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { AlertsView } from './components/AlertsView';
import { AnalyticsView } from './components/AnalyticsView';
import { DashboardView } from './components/DashboardView';
import { LandingPage } from './components/LandingPage';
import { LiveMapView } from './components/LiveMapView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { VesselRegistryView } from './components/VesselRegistryView';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import type { DashboardData, PageView, SystemSettings, Vessel } from './types';

export default function App() {
  const [page, setPage] = useState<PageView>('landing');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [focusedMmsi, setFocusedMmsi] = useState<string | null>(null);

  const refreshLiveData = useCallback(async () => {
    try {
      const [dashRes, vesselsRes] = await Promise.all([
        api.getDashboard(),
        api.getVessels(),
      ]);
      setDashboard(dashRes);
      setVessels(vesselsRes.vessels);
    } catch (err) {
      console.error('Failed to sync GhostTrack data:', err);
    }
  }, []);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => setSettings(res.settings))
      .catch((err) => console.error('Failed to load settings:', err));
  }, []);

  useEffect(() => {
    if (page === 'landing') return;
    refreshLiveData();

    const intervalSec = Math.max(2, Number(settings?.refresh_interval_sec ?? 3) || 3);
    const timer = setInterval(refreshLiveData, intervalSec * 1000);
    return () => clearInterval(timer);
  }, [page, settings?.refresh_interval_sec, refreshLiveData]);

  const handleToggleSimulation = async () => {
    if (!dashboard) return;
    if (dashboard.system.simulation_running) {
      await api.pauseSimulation();
    } else {
      await api.startSimulation();
    }
    await refreshLiveData();
  };

  const handleFocusVesselOnMap = (mmsi: string) => {
    setFocusedMmsi(mmsi);
    setPage('map');
  };

  if (page === 'landing') {
    return <LandingPage onNavigate={setPage} />;
  }

  const openAlertsCount =
    (dashboard?.stats.dark_vessel ?? 0) +
    (dashboard?.stats.signal_gap ?? 0) +
    (dashboard?.stats.mayday ?? 0);

  return (
    <WorkspaceLayout
      activePage={page}
      onNavigate={setPage}
      simulationRunning={dashboard?.system.simulation_running ?? true}
      onToggleSimulation={handleToggleSimulation}
      lastUpdate={dashboard?.system.last_update}
      openAlertsCount={openAlertsCount}
    >
      {page === 'dashboard' && (
        <DashboardView
          data={dashboard}
          vessels={vessels}
          onRefresh={refreshLiveData}
          onNavigate={setPage}
          onFocusVesselOnMap={handleFocusVesselOnMap}
        />
      )}

      {page === 'map' && (
        <LiveMapView
          vessels={vessels}
          focusedMmsi={focusedMmsi}
          onClearFocus={() => setFocusedMmsi(null)}
          settings={settings}
          onRefresh={refreshLiveData}
        />
      )}

      {page === 'vessels' && (
        <VesselRegistryView onFocusVesselOnMap={handleFocusVesselOnMap} />
      )}

      {page === 'alerts' && (
        <AlertsView
          onFocusVesselOnMap={handleFocusVesselOnMap}
          onRefreshDashboard={refreshLiveData}
        />
      )}

      {page === 'reports' && <ReportsView vessels={vessels} />}

      {page === 'analytics' && <AnalyticsView />}

      {page === 'settings' && (
        <SettingsView
          onSettingsUpdated={(updated) => {
            setSettings(updated);
            refreshLiveData();
          }}
        />
      )}
    </WorkspaceLayout>
  );
}
