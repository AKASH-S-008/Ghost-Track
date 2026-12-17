/**
 * GhostTrack AIS Monitoring Engine
 * Validates incoming AIS transmissions, tracks latest timestamps, manages
 * configurable verification timers (default 180s), checks protected area entry,
 * and handles signal recovery or escalation to Suspected Dark Vessel.
 */

import { createAlert } from './alertEngine.ts';
import {
  AISMessageInput,
  AISProviderAdapter,
  getExpectedReportingInterval,
} from './config.ts';
import { getDb } from './database.ts';
import { computeGhostTrack, saveGhostTrack } from './ghostTrack.ts';
import { getPatrolRecommendations, haversineNm } from './patrolManager.ts';

export interface VesselRow {
  mmsi: string;
  name: string;
  vessel_type: string;
  flag_country: string;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  last_ais_message: string;
  status: string;
  expected_interval_sec: number;
  gap_started_at: string | null;
  verification_deadline: string | null;
  mayday_verified: number;
  updated_at: string;
}

export class SimulatedAISAdapter implements AISProviderAdapter {
  readonly providerName = 'GhostTrack Deterministic Indian Ocean Simulator';
  readonly isSimulated = true;

  async fetchLatestMessages(): Promise<AISMessageInput[]> {
    // Messages are pushed directly by simulator.ts into ingestAISMessage()
    return [];
  }
}

export const activeAISAdapter: AISProviderAdapter = new SimulatedAISAdapter();

export function getSettingValue(key: string, fallback: string): string {
  const db = getDb();
  const row = db
    .prepare('SELECT value FROM system_settings WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

export function getSettingNumber(key: string, fallback: number): number {
  const parsed = Number(getSettingValue(key, String(fallback)));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function validateAISMessage(msg: AISMessageInput): {
  valid: boolean;
  error?: string;
} {
  if (!msg || typeof msg.mmsi !== 'string' || !/^\d{9}$/.test(msg.mmsi.trim())) {
    return { valid: false, error: 'MMSI must be a 9-digit identifier.' };
  }
  if (typeof msg.latitude !== 'number' || msg.latitude < -90 || msg.latitude > 90) {
    return { valid: false, error: 'Latitude must be between -90 and 90.' };
  }
  if (typeof msg.longitude !== 'number' || msg.longitude < -180 || msg.longitude > 180) {
    return { valid: false, error: 'Longitude must be between -180 and 180.' };
  }
  if (typeof msg.speed !== 'number' || msg.speed < 0 || msg.speed > 60) {
    return { valid: false, error: 'Speed must be between 0 and 60 knots.' };
  }
  if (typeof msg.heading !== 'number' || msg.heading < 0 || msg.heading >= 360) {
    return { valid: false, error: 'Heading must be between 0 and 359 degrees.' };
  }
  return { valid: true };
}

/**
 * Checks whether coordinates fall inside any monitored Marine Protected Area.
 */
export function checkProtectedAreaEntry(lat: number, lon: number): {
  inside: boolean;
  areaName?: string;
  restriction?: string;
} {
  const db = getDb();
  const areas = db.prepare('SELECT * FROM protected_areas').all() as Array<{
    id: string;
    name: string;
    center_lat: number;
    center_lon: number;
    radius_nm: number;
    restriction_level: string;
  }>;

  for (const area of areas) {
    const dist = haversineNm(lat, lon, area.center_lat, area.center_lon);
    if (dist <= area.radius_nm) {
      return {
        inside: true,
        areaName: area.name,
        restriction: area.restriction_level,
      };
    }
  }
  return { inside: false };
}

/**
 * Processes an incoming AIS message, updates vessel coordinates, checks for
 * signal recovery from a previous gap, and checks Marine Protected Area boundaries.
 */
export function ingestAISMessage(msg: AISMessageInput): {
  ok: boolean;
  error?: string;
  recovered?: boolean;
} {
  const validation = validateAISMessage(msg);
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const db = getDb();
  const nowIso = msg.timestamp ?? new Date().toISOString();
  const vessel = db
    .prepare('SELECT * FROM vessels WHERE mmsi = ?')
    .get(msg.mmsi) as VesselRow | undefined;

  if (!vessel) {
    return { ok: false, error: `Unknown vessel MMSI ${msg.mmsi}` };
  }

  // Record message in ais_messages history
  db.prepare(`
    INSERT INTO ais_messages (mmsi, latitude, longitude, speed, heading, message_type, source, received_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    msg.mmsi,
    Number(msg.latitude.toFixed(4)),
    Number(msg.longitude.toFixed(4)),
    Number(msg.speed.toFixed(1)),
    Math.round(msg.heading) % 360,
    msg.messageType ?? 'PositionReport',
    msg.source ?? 'SimulatedAIS',
    nowIso
  );

  // Keep message table tidy per vessel (retain most recent 40 breadcrumbs per vessel)
  db.prepare(`
    DELETE FROM ais_messages
    WHERE mmsi = ? AND id NOT IN (
      SELECT id FROM ais_messages WHERE mmsi = ? ORDER BY received_at DESC, id DESC LIMIT 40
    )
  `).run(msg.mmsi, msg.mmsi);

  const wasDarkOrGap = vessel.status === 'signal_gap' || vessel.status === 'dark_vessel';
  const expectedInterval = getExpectedReportingInterval(vessel.vessel_type, msg.speed);

  let nextStatus = vessel.status;
  if (wasDarkOrGap) {
    nextStatus = 'cleared';
  } else if (vessel.status === 'mayday') {
    nextStatus = 'mayday';
  } else if (vessel.status !== 'cleared') {
    nextStatus = 'normal';
  }

  db.prepare(`
    UPDATE vessels
    SET latitude = ?,
        longitude = ?,
        speed = ?,
        heading = ?,
        last_ais_message = ?,
        status = ?,
        expected_interval_sec = ?,
        gap_started_at = CASE WHEN ? IN ('normal', 'cleared') THEN NULL ELSE gap_started_at END,
        verification_deadline = CASE WHEN ? IN ('normal', 'cleared') THEN NULL ELSE verification_deadline END,
        updated_at = ?
    WHERE mmsi = ?
  `).run(
    Number(msg.latitude.toFixed(4)),
    Number(msg.longitude.toFixed(4)),
    Number(msg.speed.toFixed(1)),
    Math.round(msg.heading) % 360,
    nowIso,
    nextStatus,
    expectedInterval,
    nextStatus,
    nextStatus,
    nowIso,
    msg.mmsi
  );

  if (wasDarkOrGap) {
    handleSignalRecovery(vessel, msg.latitude, msg.longitude, nowIso);
  }

  // Check Protected Area geofence if alerts are enabled
  const alertOnMpa = getSettingValue('alert_on_protected_area', 'true') === 'true';
  if (alertOnMpa && (vessel.vessel_type.toLowerCase().includes('fishing') || vessel.vessel_type.toLowerCase().includes('trawler') || vessel.vessel_type.toLowerCase().includes('longliner'))) {
    const mpa = checkProtectedAreaEntry(msg.latitude, msg.longitude);
    if (mpa.inside && mpa.areaName) {
      createAlert({
        mmsi: vessel.mmsi,
        vesselName: vessel.name,
        alertType: 'PROTECTED_AREA',
        severity: 'high',
        latitude: msg.latitude,
        longitude: msg.longitude,
        recommendedAction: `Vessel operating inside ${mpa.areaName} (${mpa.restriction}). Human review recommended to verify transit permit or fishing activity.`,
        notes: `Protected area boundary check triggered (Simulation Mode).`,
      });
    }
  }

  return { ok: true, recovered: wasDarkOrGap };
}

function handleSignalRecovery(
  vessel: VesselRow,
  lat: number,
  lon: number,
  nowIso: string
): void {
  const db = getDb();
  const gapStartMs = vessel.gap_started_at
    ? new Date(vessel.gap_started_at).getTime()
    : new Date(vessel.last_ais_message).getTime();
  const gapDurationSec = Math.max(
    1,
    Math.round((new Date(nowIso).getTime() - gapStartMs) / 1000)
  );

  const alertOnRecovery = getSettingValue('alert_on_recovery', 'true') === 'true';
  if (alertOnRecovery) {
    createAlert({
      mmsi: vessel.mmsi,
      vesselName: vessel.name,
      alertType: 'SIGNAL_RECOVERED',
      severity: 'low',
      latitude: lat,
      longitude: lon,
      recommendedAction: `AIS signal resumed after ${gapDurationSec}s gap. Vessel status updated to Cleared; verify logbook if gap exceeded normal threshold.`,
      notes: `Automatic signal restoration recorded.`,
    });
  }

  // Close open ghost track and update/record incident as cleared
  db.prepare('DELETE FROM ghost_tracks WHERE mmsi = ?').run(vessel.mmsi);
  const openIncident = db
    .prepare(
      `SELECT id FROM incidents WHERE mmsi = ? AND status != 'resolved' ORDER BY id DESC LIMIT 1`
    )
    .get(vessel.mmsi) as { id: number } | undefined;

  if (openIncident) {
    db.prepare(`
      UPDATE incidents
      SET status = 'resolved',
          gap_duration_sec = ?,
          summary = summary || ' AIS signal later resumed and incident was cleared.',
          closed_at = ?
      WHERE id = ?
    `).run(gapDurationSec, nowIso, openIncident.id);
  } else {
    const countRow = db
      .prepare('SELECT COUNT(*) as c FROM incidents')
      .get() as { c: number };
    const code = `INC-2026-${String(countRow.c + 1).padStart(3, '0')}`;
    db.prepare(`
      INSERT INTO incidents (
        incident_code, mmsi, vessel_name, incident_type, status, gap_duration_sec,
        last_lat, last_lon, summary, created_at, closed_at
      ) VALUES (?, ?, ?, 'AIS Signal Recovery (Cleared)', 'resolved', ?, ?, ?, ?, ?, ?)
    `).run(
      code,
      vessel.mmsi,
      vessel.name,
      gapDurationSec,
      Number(lat.toFixed(4)),
      Number(lon.toFixed(4)),
      `Vessel experienced a ${gapDurationSec}s AIS gap before restoring signal. Marked as cleared.`,
      nowIso,
      nowIso
    );
  }
}

/**
 * Starts a configurable verification timer (default 180s) for a vessel whose AIS dropped.
 */
export function startSignalGap(mmsi: string, customTimeoutSec?: number): boolean {
  const db = getDb();
  const vessel = db
    .prepare('SELECT * FROM vessels WHERE mmsi = ?')
    .get(mmsi) as VesselRow | undefined;
  if (!vessel) return false;

  const verificationSec =
    customTimeoutSec ?? getSettingNumber('verification_duration_sec', 180);
  const now = new Date();
  const deadline = new Date(now.getTime() + verificationSec * 1000);

  db.prepare(`
    UPDATE vessels
    SET status = 'signal_gap',
        gap_started_at = ?,
        verification_deadline = ?,
        updated_at = ?
    WHERE mmsi = ?
  `).run(now.toISOString(), deadline.toISOString(), now.toISOString(), mmsi);

  if (getSettingValue('alert_on_gap', 'true') === 'true') {
    createAlert({
      mmsi: vessel.mmsi,
      vesselName: vessel.name,
      alertType: 'AIS_GAP',
      severity: 'medium',
      latitude: vessel.latitude,
      longitude: vessel.longitude,
      recommendedAction: `AIS signal lost. ${verificationSec}-second verification countdown started. Wait for signal return or check regional VHF reception.`,
      notes: 'Missing AIS transmission does not confirm illegal activity; verification pending.',
    });
  }
  return true;
}

/**
 * Evaluates all vessels in 'signal_gap' or 'dark_vessel' states.
 * When verification_deadline passes, flags the vessel as Suspected Dark Vessel,
 * computes a dead-reckoning Ghost Track, logs an alert, and creates an incident.
 */
export function evaluateTimersAndGhostTracks(): void {
  const db = getDb();
  const now = new Date();
  const nowIso = now.toISOString();

  // 1. Check vessels in signal_gap whose verification timer has expired
  const expiredGaps = db
    .prepare(
      `SELECT * FROM vessels WHERE status = 'signal_gap' AND verification_deadline IS NOT NULL`
    )
    .all() as unknown as VesselRow[];

  for (const v of expiredGaps) {
    if (!v.verification_deadline) continue;
    const deadlineMs = new Date(v.verification_deadline).getTime();
    if (now.getTime() >= deadlineMs) {
      const gapStartMs = v.gap_started_at
        ? new Date(v.gap_started_at).getTime()
        : new Date(v.last_ais_message).getTime();
      const elapsedSec = Math.max(180, Math.round((now.getTime() - gapStartMs) / 1000));

      db.prepare(`
        UPDATE vessels
        SET status = 'dark_vessel',
            updated_at = ?
        WHERE mmsi = ?
      `).run(nowIso, v.mmsi);

      const track = computeGhostTrack({
        mmsi: v.mmsi,
        lastLat: v.latitude,
        lastLon: v.longitude,
        speedKnots: v.speed,
        headingDeg: v.heading,
        elapsedSeconds: elapsedSec,
      });
      saveGhostTrack(track);

      const patrols = getPatrolRecommendations(track.predictedLat, track.predictedLon);
      const nearestPatrol = patrols.find((p) => p.is_recommended) ?? patrols[0];

      const alertId = createAlert({
        mmsi: v.mmsi,
        vesselName: v.name,
        alertType: 'DARK_VESSEL',
        severity: 'high',
        latitude: v.latitude,
        longitude: v.longitude,
        recommendedAction: `Verification timer expired with no AIS resumption. Suspected dark vessel requires human verification. Nearest available patrol: ${nearestPatrol ? `${nearestPatrol.name} (${nearestPatrol.distance_nm} nm)` : 'None'}.`,
        notes:
          'Estimated dead-reckoning track generated. Could reflect equipment fault, poor coverage, or intentional shutdown.',
      });

      const existingIncident = db
        .prepare(
          `SELECT id FROM incidents WHERE mmsi = ? AND status != 'resolved' ORDER BY id DESC LIMIT 1`
        )
        .get(v.mmsi) as { id: number } | undefined;

      if (!existingIncident) {
        const countRow = db
          .prepare('SELECT COUNT(*) as c FROM incidents')
          .get() as { c: number };
        const code = `INC-2026-${String(countRow.c + 1).padStart(3, '0')}`;
        db.prepare(`
          INSERT INTO incidents (
            incident_code, mmsi, vessel_name, alert_id, incident_type, status, gap_duration_sec,
            last_lat, last_lon, predicted_lat, predicted_lon, uncertainty_nm,
            recommended_patrol_id, patrol_distance_nm, summary, created_at
          ) VALUES (?, ?, ?, ?, 'Suspected Dark Vessel', 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          code,
          v.mmsi,
          v.name,
          alertId,
          elapsedSec,
          v.latitude,
          v.longitude,
          track.predictedLat,
          track.predictedLon,
          track.uncertaintyRadiusNm,
          nearestPatrol?.id ?? null,
          nearestPatrol?.distance_nm ?? null,
          `AIS gap exceeded verification threshold. Estimated dead-reckoning position calculated (${track.uncertaintyRadiusNm} nm uncertainty radius). Requires human verification.`,
          nowIso
        );
      }
    }
  }

  // 2. Refresh dead-reckoning predictions for active dark vessels
  const darkVessels = db
    .prepare(`SELECT * FROM vessels WHERE status = 'dark_vessel'`)
    .all() as unknown as VesselRow[];

  for (const dv of darkVessels) {
    const baseMs = dv.gap_started_at
      ? new Date(dv.gap_started_at).getTime()
      : new Date(dv.last_ais_message).getTime();
    const elapsedSec = Math.max(180, Math.round((now.getTime() - baseMs) / 1000));
    const track = computeGhostTrack({
      mmsi: dv.mmsi,
      lastLat: dv.latitude,
      lastLon: dv.longitude,
      speedKnots: dv.speed,
      headingDeg: dv.heading,
      elapsedSeconds: elapsedSec,
    });
    saveGhostTrack(track);
  }
}

export function triggerMaydayForVessel(mmsi: string): boolean {
  const db = getDb();
  const vessel = db
    .prepare('SELECT * FROM vessels WHERE mmsi = ?')
    .get(mmsi) as VesselRow | undefined;
  if (!vessel) return false;

  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE vessels
    SET status = 'mayday',
        mayday_verified = 1,
        gap_started_at = NULL,
        verification_deadline = NULL,
        updated_at = ?
    WHERE mmsi = ?
  `).run(nowIso, mmsi);

  const patrols = getPatrolRecommendations(vessel.latitude, vessel.longitude);
  const nearest = patrols.find((p) => p.is_recommended) ?? patrols[0];

  const alertId = createAlert({
    mmsi: vessel.mmsi,
    vesselName: vessel.name,
    alertType: 'MAYDAY_VERIFIED',
    severity: 'critical',
    latitude: vessel.latitude,
    longitude: vessel.longitude,
    recommendedAction: `Verified simulated Mayday distress call received. Recommend rescue assessment by nearest unit: ${nearest ? `${nearest.name} (${nearest.distance_nm} nm)` : 'Check patrol availability'}.`,
    notes: 'Simulated Mayday demonstration event — not a real distress transmission.',
  });

  const countRow = db
    .prepare('SELECT COUNT(*) as c FROM incidents')
    .get() as { c: number };
  const code = `INC-2026-${String(countRow.c + 1).padStart(3, '0')}`;
  db.prepare(`
    INSERT INTO incidents (
      incident_code, mmsi, vessel_name, alert_id, incident_type, status, gap_duration_sec,
      last_lat, last_lon, predicted_lat, predicted_lon, uncertainty_nm,
      recommended_patrol_id, patrol_distance_nm, summary, created_at
    ) VALUES (?, ?, ?, ?, 'Verified Mayday Distress', 'open', 0, ?, ?, ?, ?, 0.5, ?, ?, ?, ?)
  `).run(
    code,
    vessel.mmsi,
    vessel.name,
    alertId,
    vessel.latitude,
    vessel.longitude,
    vessel.latitude,
    vessel.longitude,
    nearest?.id ?? null,
    nearest?.distance_nm ?? null,
    `Simulated verified Mayday event triggered for demonstration. Nearest rescue-capable patrol unit identified for operator review.`,
    nowIso
  );

  return true;
}
