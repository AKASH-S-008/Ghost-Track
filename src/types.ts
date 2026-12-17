export type VesselStatus =
  | 'normal'
  | 'signal_gap'
  | 'dark_vessel'
  | 'mayday'
  | 'cleared';

export type PageView =
  | 'landing'
  | 'dashboard'
  | 'map'
  | 'vessels'
  | 'alerts'
  | 'reports'
  | 'analytics'
  | 'settings';

export interface Vessel {
  mmsi: string;
  name: string;
  vessel_type: string;
  flag_country: string;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  last_ais_message: string;
  status: VesselStatus;
  expected_interval_sec: number;
  gap_started_at: string | null;
  verification_deadline: string | null;
  mayday_verified: number;
  updated_at: string;
}

export interface AISMessage {
  id: number;
  mmsi: string;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  message_type: string;
  source: string;
  received_at: string;
}

export interface AlertItem {
  id: number;
  alert_code: string;
  mmsi: string;
  vessel_name: string;
  alert_type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  latitude: number;
  longitude: number;
  detected_at: string;
  status: 'open' | 'reviewed' | 'resolved';
  recommended_action: string;
  notes: string | null;
  reviewed_at: string | null;
  resolved_at: string | null;
}

export interface GhostWaypoint {
  lat: number;
  lon: number;
  label: string;
  minutesOffset: number;
}

export interface GhostTrackItem {
  id: number;
  mmsi: string;
  vessel_name?: string;
  flag_country?: string;
  vessel_type?: string;
  last_lat: number;
  last_lon: number;
  speed_knots: number;
  heading_deg: number;
  elapsed_seconds: number;
  predicted_lat: number;
  predicted_lon: number;
  uncertainty_radius_nm: number;
  waypoints: GhostWaypoint[];
  disclaimer?: string;
  created_at: string;
}

export interface PatrolUnit {
  id: string;
  patrol_code: string;
  name: string;
  unit_type: string;
  latitude: number;
  longitude: number;
  speed_knots: number;
  availability: string;
  home_port: string;
  updated_at: string;
  distance_nm: number | null;
  distance_km: number | null;
  eta_hours: number | null;
  is_recommended: boolean;
}

export interface ProtectedArea {
  id: string;
  name: string;
  designation: string;
  center_lat: number;
  center_lon: number;
  radius_nm: number;
  polygon: [number, number][];
  restriction_level: string;
  description: string;
}

export interface IncidentItem {
  id: number;
  incident_code: string;
  mmsi: string;
  vessel_name: string;
  alert_id: number | null;
  incident_type: string;
  status: string;
  gap_duration_sec: number;
  last_lat: number;
  last_lon: number;
  predicted_lat: number | null;
  predicted_lon: number | null;
  uncertainty_nm: number | null;
  recommended_patrol_id: string | null;
  patrol_distance_nm: number | null;
  patrol_name?: string | null;
  flag_country?: string;
  vessel_type?: string;
  speed?: number;
  heading?: number;
  last_ais_message?: string;
  summary: string;
  created_at: string;
  closed_at: string | null;
}

export interface DashboardData {
  stats: {
    total: number;
    normal: number;
    signal_gap: number;
    dark_vessel: number;
    mayday: number;
    cleared: number;
    active_patrols: number;
    total_patrols: number;
  };
  recent_alerts: AlertItem[];
  activity_feed: AISMessage[];
  active_gaps: Array<{
    mmsi: string;
    name: string;
    gap_started_at: string | null;
    verification_deadline: string | null;
    remaining_seconds: number;
  }>;
  system: {
    ais_provider: string;
    is_simulated: boolean;
    simulation_running: boolean;
    last_update: string;
    tick_count: number;
    health: string;
  };
}

export interface AnalyticsData {
  is_simulated: boolean;
  summary: {
    total_monitored: number;
    ais_gaps: number;
    suspected_dark_vessels: number;
    cleared_incidents: number;
    protected_area_incidents: number;
    total_alerts: number;
  };
  status_distribution: Record<VesselStatus, number>;
  alert_breakdown: Record<string, number>;
  daily_trends: Array<{
    day: string;
    ais_gaps: number;
    dark_vessels: number;
    cleared: number;
  }>;
  patrol_readiness: Array<{
    name: string;
    availability: string;
    speed_knots: number;
  }>;
}

export interface SystemSettings {
  ais_timeout_sec: string;
  verification_duration_sec: string;
  map_default_lat: string;
  map_default_lon: string;
  map_default_zoom: string;
  alert_on_gap: string;
  alert_on_protected_area: string;
  alert_on_recovery: string;
  demo_mode: string;
  simulation_speed: string;
  refresh_interval_sec: string;
}

export const VESSEL_STATUS_META: Record<
  VesselStatus,
  { label: string; colorHex: string; textClass: string; dotClass: string }
> = {
  normal: {
    label: 'Normal',
    colorHex: '#10B981',
    textClass: 'text-emerald-400',
    dotClass: 'bg-emerald-400',
  },
  signal_gap: {
    label: 'Signal Gap',
    colorHex: '#F59E0B',
    textClass: 'text-amber-400',
    dotClass: 'bg-amber-400',
  },
  dark_vessel: {
    label: 'Suspected Dark',
    colorHex: '#EF4444',
    textClass: 'text-red-400',
    dotClass: 'bg-red-400',
  },
  mayday: {
    label: 'Mayday / Rescue',
    colorHex: '#3B82F6',
    textClass: 'text-blue-400',
    dotClass: 'bg-blue-400',
  },
  cleared: {
    label: 'Cleared',
    colorHex: '#94A3B8',
    textClass: 'text-slate-400',
    dotClass: 'bg-slate-400',
  },
};

export function formatUtcTime(iso: string | null | undefined): string {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function formatCoord(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(3)}°${latDir}, ${Math.abs(lon).toFixed(3)}°${lonDir}`;
}
