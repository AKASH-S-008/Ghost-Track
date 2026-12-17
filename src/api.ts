import type {
  AISMessage,
  AlertItem,
  AnalyticsData,
  DashboardData,
  GhostTrackItem,
  IncidentItem,
  PatrolUnit,
  ProtectedArea,
  SystemSettings,
  Vessel,
} from './types';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getDashboard: () => requestJson<DashboardData>('/api/dashboard'),

  getVessels: (params?: { search?: string; status?: string; sort?: string }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.status && params.status !== 'all') query.set('status', params.status);
    if (params?.sort) query.set('sort', params.sort);
    const qs = query.toString();
    return requestJson<{ vessels: Vessel[] }>(`/api/vessels${qs ? `?${qs}` : ''}`);
  },

  getVesselDetail: (mmsi: string) =>
    requestJson<{
      vessel: Vessel;
      history: AISMessage[];
      ghost_track: GhostTrackItem | null;
      alerts: AlertItem[];
      nearby_patrols: PatrolUnit[];
    }>(`/api/vessels/${encodeURIComponent(mmsi)}`),

  getAlerts: (params?: { status?: string; severity?: string }) => {
    const query = new URLSearchParams();
    if (params?.status && params.status !== 'all') query.set('status', params.status);
    if (params?.severity && params.severity !== 'all') query.set('severity', params.severity);
    const qs = query.toString();
    return requestJson<{ alerts: AlertItem[] }>(`/api/alerts${qs ? `?${qs}` : ''}`);
  },

  reviewAlert: (id: number, notes?: string) =>
    requestJson<{ success: boolean }>(`/api/alerts/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    }),

  resolveAlert: (id: number, notes?: string) =>
    requestJson<{ success: boolean }>(`/api/alerts/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    }),

  getGhostTracks: () => requestJson<{ ghost_tracks: GhostTrackItem[] }>('/api/ghost-tracks'),

  getProtectedAreas: () =>
    requestJson<{ protected_areas: ProtectedArea[] }>('/api/protected-areas'),

  getPatrols: (params?: { mmsi?: string; lat?: number; lon?: number }) => {
    const query = new URLSearchParams();
    if (params?.mmsi) query.set('mmsi', params.mmsi);
    if (typeof params?.lat === 'number' && typeof params?.lon === 'number') {
      query.set('lat', String(params.lat));
      query.set('lon', String(params.lon));
    }
    const qs = query.toString();
    return requestJson<{ patrols: PatrolUnit[]; disclaimer: string }>(
      `/api/patrols${qs ? `?${qs}` : ''}`
    );
  },

  getAnalytics: () => requestJson<AnalyticsData>('/api/analytics'),

  getIncidents: () => requestJson<{ incidents: IncidentItem[] }>('/api/incidents'),

  generateReport: (payload: { mmsi?: string; incidentId?: number }) =>
    requestJson<{ incident: IncidentItem; pdf_url: string }>('/api/reports/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSettings: () => requestJson<{ settings: SystemSettings }>('/api/settings'),

  saveSettings: (settings: Partial<SystemSettings>) =>
    requestJson<{ settings: SystemSettings }>('/api/settings', {
      method: 'POST',
      body: JSON.stringify({ settings }),
    }),

  startSimulation: () =>
    requestJson<{ success: boolean; running: boolean }>('/api/simulation/start', {
      method: 'POST',
    }),

  pauseSimulation: () =>
    requestJson<{ success: boolean; running: boolean }>('/api/simulation/pause', {
      method: 'POST',
    }),

  resetSimulation: () =>
    requestJson<{ success: boolean; running: boolean }>('/api/simulation/reset', {
      method: 'POST',
    }),

  triggerGap: (payload?: { mmsi?: string; fastExpire?: boolean }) =>
    requestJson<{ success: boolean; vessel: Vessel }>('/api/simulation/trigger-gap', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),

  triggerMayday: (payload?: { mmsi?: string }) =>
    requestJson<{ success: boolean; vessel: Vessel }>('/api/simulation/trigger-mayday', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),

  restoreSignal: (payload?: { mmsi?: string }) =>
    requestJson<{ success: boolean; vessel: Vessel }>('/api/simulation/restore-signal', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),

  triggerProtectedArea: (payload?: { mmsi?: string }) =>
    requestJson<{ success: boolean; vessel: Vessel; areaName?: string }>(
      '/api/simulation/trigger-protected-area',
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      }
    ),
};
