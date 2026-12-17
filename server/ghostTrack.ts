/**
 * GhostTrack Dead-Reckoning Prediction Engine
 * Estimates missing vessel trajectories using spherical Earth great-circle
 * navigation formulas. All outputs are explicitly labeled as estimates,
 * never confirmed positions.
 */

import { EARTH_RADIUS_NM } from './config.ts';
import { getDb } from './database.ts';

export interface GhostTrackWaypoint {
  lat: number;
  lon: number;
  label: string;
  minutesOffset: number;
}

export interface GhostTrackResult {
  mmsi: string;
  lastLat: number;
  lastLon: number;
  speedKnots: number;
  headingDeg: number;
  elapsedSeconds: number;
  predictedLat: number;
  predictedLon: number;
  uncertaintyRadiusNm: number;
  waypoints: GhostTrackWaypoint[];
  isEstimate: true;
  disclaimer: string;
}

/**
 * Great-circle forward projection from (lat, lon) along bearing (deg) for distance (nm).
 */
export function projectPosition(
  latDeg: number,
  lonDeg: number,
  bearingDeg: number,
  distanceNm: number
): { lat: number; lon: number } {
  const lat1 = (latDeg * Math.PI) / 180;
  const lon1 = (lonDeg * Math.PI) / 180;
  const bearing = (bearingDeg * Math.PI) / 180;
  const angularDist = distanceNm / EARTH_RADIUS_NM;

  const sinLat2 =
    Math.sin(lat1) * Math.cos(angularDist) +
    Math.cos(lat1) * Math.sin(angularDist) * Math.cos(bearing);
  const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)));

  const y = Math.sin(bearing) * Math.sin(angularDist) * Math.cos(lat1);
  const x = Math.cos(angularDist) - Math.sin(lat1) * Math.sin(lat2);
  const lon2 = lon1 + Math.atan2(y, x);

  // Normalize longitude to [-180, 180]
  const normLon = (((lon2 * 180) / Math.PI + 540) % 360) - 180;

  return {
    lat: Number(((lat2 * 180) / Math.PI).toFixed(4)),
    lon: Number(normLon.toFixed(4)),
  };
}

/**
 * Calculates dead-reckoning trajectory and growing uncertainty circle.
 */
export function computeGhostTrack(params: {
  mmsi: string;
  lastLat: number;
  lastLon: number;
  speedKnots: number;
  headingDeg: number;
  elapsedSeconds: number;
}): GhostTrackResult {
  const { mmsi, lastLat, lastLon, speedKnots, headingDeg } = params;
  const elapsedSeconds = Math.max(60, Math.round(params.elapsedSeconds));
  const elapsedHours = elapsedSeconds / 3600;
  const effectiveSpeed = Math.max(0.5, speedKnots);
  const traveledNm = effectiveSpeed * elapsedHours;

  const waypoints: GhostTrackWaypoint[] = [
    {
      lat: Number(lastLat.toFixed(4)),
      lon: Number(lastLon.toFixed(4)),
      label: 'Last Confirmed AIS',
      minutesOffset: 0,
    },
  ];

  // Interpolated track up to current estimated elapsed time
  for (const fraction of [0.33, 0.66, 1.0]) {
    const pos = projectPosition(lastLat, lastLon, headingDeg, traveledNm * fraction);
    const mins = Math.round((elapsedSeconds * fraction) / 60);
    waypoints.push({
      lat: pos.lat,
      lon: pos.lon,
      label: fraction === 1 ? 'Estimated Current Position' : `Estimated +${mins}m`,
      minutesOffset: mins,
    });
  }

  // Forward projection (+30m beyond current estimate) to show likely corridor
  const futurePos = projectPosition(
    lastLat,
    lastLon,
    headingDeg,
    effectiveSpeed * (elapsedHours + 0.5)
  );
  waypoints.push({
    lat: futurePos.lat,
    lon: futurePos.lon,
    label: `Projected +${Math.round(elapsedSeconds / 60) + 30}m Corridor`,
    minutesOffset: Math.round(elapsedSeconds / 60) + 30,
  });

  const currentEstimate = waypoints[3];
  // Uncertainty expands with elapsed time + drift margin
  const uncertaintyRadiusNm = Number(
    Math.max(1.5, elapsedHours * Math.max(effectiveSpeed * 0.25, 2.5) + 1.2).toFixed(2)
  );

  return {
    mmsi,
    lastLat: Number(lastLat.toFixed(4)),
    lastLon: Number(lastLon.toFixed(4)),
    speedKnots,
    headingDeg,
    elapsedSeconds,
    predictedLat: currentEstimate.lat,
    predictedLon: currentEstimate.lon,
    uncertaintyRadiusNm,
    waypoints,
    isEstimate: true,
    disclaimer:
      'Dead-reckoning estimate based on last known course and speed. Not a confirmed vessel position.',
  };
}

export function saveGhostTrack(track: GhostTrackResult): void {
  const db = getDb();
  const nowIso = new Date().toISOString();

  // Replace latest track for the same MMSI or insert a new snapshot
  db.prepare('DELETE FROM ghost_tracks WHERE mmsi = ?').run(track.mmsi);
  db.prepare(`
    INSERT INTO ghost_tracks (
      mmsi, last_lat, last_lon, speed_knots, heading_deg, elapsed_seconds,
      predicted_lat, predicted_lon, uncertainty_radius_nm, path_json, is_estimate, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    track.mmsi,
    track.lastLat,
    track.lastLon,
    track.speedKnots,
    track.headingDeg,
    track.elapsedSeconds,
    track.predictedLat,
    track.predictedLon,
    track.uncertaintyRadiusNm,
    JSON.stringify(track.waypoints),
    nowIso
  );
}
