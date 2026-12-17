/**
 * GhostTrack Configuration & Shared Domain Types
 * Team VISION AQUA — UN SDG 14: Life Below Water
 */

export type VesselStatus =
  | 'normal'
  | 'signal_gap'
  | 'dark_vessel'
  | 'mayday'
  | 'cleared';

export type AlertType =
  | 'AIS_GAP'
  | 'TIMER_EXPIRED'
  | 'DARK_VESSEL'
  | 'PROTECTED_AREA'
  | 'SIGNAL_RECOVERED'
  | 'MAYDAY_VERIFIED';

export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';

export type AlertStatus = 'open' | 'reviewed' | 'resolved';

export interface AISMessageInput {
  mmsi: string;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  messageType?: string;
  source?: string;
  timestamp?: string;
}

/**
 * Adapter interface so a real AIS data provider (e.g., terrestrial receiver or
 * authorized coastal feed) can replace or supplement the simulator later.
 */
export interface AISProviderAdapter {
  readonly providerName: string;
  readonly isSimulated: boolean;
  fetchLatestMessages(): Promise<AISMessageInput[]>;
}

/**
 * Adapter interface for future authorized maritime authority notifications.
 * In demonstration mode, notifications stay strictly internal and are never
 * dispatched to real coast guard channels.
 */
export interface AuthorityNotificationAdapter {
  readonly mode: 'demonstration' | 'authorized';
  notify(payload: {
    alertCode: string;
    mmsi: string;
    vesselName: string;
    alertType: AlertType;
    severity: AlertSeverity;
    summary: string;
  }): void;
}

export const DEFAULT_SETTINGS: Record<string, string> = {
  ais_timeout_sec: '180',
  verification_duration_sec: '180',
  map_default_lat: '10.2',
  map_default_lon: '77.5',
  map_default_zoom: '5',
  alert_on_gap: 'true',
  alert_on_protected_area: 'true',
  alert_on_recovery: 'true',
  demo_mode: 'true',
  simulation_speed: '1',
  refresh_interval_sec: '3',
};

/**
 * Expected AIS broadcast intervals (in seconds) vary by vessel class and speed.
 * Larger vessels or fast-moving ships broadcast more frequently than stationary craft.
 */
export function getExpectedReportingInterval(
  vesselType: string,
  speedKnots: number
): number {
  const normalized = vesselType.toLowerCase();
  if (speedKnots < 1.5) return 90;
  if (normalized.includes('passenger') || normalized.includes('ferry')) return 15;
  if (normalized.includes('cargo') || normalized.includes('container')) return 20;
  if (normalized.includes('tanker')) return 25;
  if (normalized.includes('research')) return 30;
  if (normalized.includes('fishing') || normalized.includes('trawler') || normalized.includes('longliner')) {
    return 40;
  }
  return 30;
}

export const EARTH_RADIUS_NM = 3440.065;
export const EARTH_RADIUS_KM = 6371.0;

export const STATUS_LABELS: Record<VesselStatus, string> = {
  normal: 'Normal',
  signal_gap: 'Signal Gap',
  dark_vessel: 'Suspected Dark Vessel',
  mayday: 'Mayday / Rescue',
  cleared: 'Cleared',
};
