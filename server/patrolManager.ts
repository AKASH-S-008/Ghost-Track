/**
 * GhostTrack Patrol Recommendation Engine
 * Computes great-circle Haversine distances from suspected vessels to registered
 * patrol units and recommends the nearest available asset.
 * Recommendation only — never dispatches autonomously.
 */

import { EARTH_RADIUS_NM } from './config.ts';
import { getDb } from './database.ts';

export interface PatrolUnitWithDistance {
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

export function haversineNm(
  lat1Deg: number,
  lon1Deg: number,
  lat2Deg: number,
  lon2Deg: number
): number {
  const lat1 = (lat1Deg * Math.PI) / 180;
  const lat2 = (lat2Deg * Math.PI) / 180;
  const dLat = ((lat2Deg - lat1Deg) * Math.PI) / 180;
  const dLon = ((lon2Deg - lon1Deg) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_NM * c;
}

export function getPatrolRecommendations(
  targetLat?: number,
  targetLon?: number
): PatrolUnitWithDistance[] {
  const db = getDb();
  const patrols = db.prepare('SELECT * FROM patrol_units ORDER BY id ASC').all() as Array<{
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
  }>;

  if (typeof targetLat !== 'number' || typeof targetLon !== 'number') {
    return patrols.map((p) => ({
      ...p,
      distance_nm: null,
      distance_km: null,
      eta_hours: null,
      is_recommended: false,
    }));
  }

  const enriched = patrols.map((p) => {
    const distNm = haversineNm(targetLat, targetLon, p.latitude, p.longitude);
    const distKm = distNm * 1.852;
    const etaHours = p.speed_knots > 0 ? distNm / p.speed_knots : null;
    return {
      ...p,
      distance_nm: Number(distNm.toFixed(1)),
      distance_km: Number(distKm.toFixed(1)),
      eta_hours: etaHours !== null ? Number(etaHours.toFixed(1)) : null,
      is_recommended: false,
    };
  });

  enriched.sort((a, b) => (a.distance_nm ?? 99999) - (b.distance_nm ?? 99999));

  const nearestAvailable = enriched.find((p) => p.availability === 'available');
  if (nearestAvailable) {
    nearestAvailable.is_recommended = true;
  }

  return enriched;
}
