/**
 * GhostTrack Deterministic Simulation Engine
 * Advances simulated Indian Ocean vessels smoothly, drives verification countdowns,
 * and exposes all 6 hackathon demonstration scenarios via backend controls.
 */

import {
  evaluateTimersAndGhostTracks,
  getSettingNumber,
  ingestAISMessage,
  startSignalGap,
  triggerMaydayForVessel,
  VesselRow,
} from './aisMonitor.ts';
import { createAlert } from './alertEngine.ts';
import { getDb, resetDatabaseToSeed } from './database.ts';
import { projectPosition } from './ghostTrack.ts';

class SimulationController {
  private running = true;
  private tickTimer: NodeJS.Timeout | null = null;
  private lastTickAt: string = new Date().toISOString();
  private tickCount = 0;

  startLoop(): void {
    if (this.tickTimer) return;
    this.running = true;
    this.tickTimer = setInterval(() => {
      if (this.running) {
        this.stepSimulation();
      }
    }, 3000);
  }

  start(): void {
    this.running = true;
    this.startLoop();
  }

  pause(): void {
    this.running = false;
  }

  isRunning(): boolean {
    return this.running;
  }

  getLastTickAt(): string {
    return this.lastTickAt;
  }

  getTickCount(): number {
    return this.tickCount;
  }

  reset(): void {
    const db = getDb();
    resetDatabaseToSeed(db);
    this.tickCount = 0;
    this.lastTickAt = new Date().toISOString();
    this.running = true;
  }

  /**
   * Advances simulation by one 3-second step (multiplied by configured simulation_speed).
   */
  stepSimulation(): void {
    const db = getDb();
    const speedMultiplier = Math.min(20, Math.max(1, getSettingNumber('simulation_speed', 1)));
    const simulatedSeconds = 3 * speedMultiplier;
    const nowIso = new Date().toISOString();

    const vessels = db.prepare('SELECT * FROM vessels').all() as unknown as VesselRow[];

    for (const v of vessels) {
      // Only normal and cleared vessels continue broadcasting AIS messages
      if (v.status === 'normal' || v.status === 'cleared') {
        const distanceNm = (v.speed * simulatedSeconds) / 3600;
        const nextPos = projectPosition(v.latitude, v.longitude, v.heading, distanceNm);

        // Keep vessels safely inside Indian Ocean demonstration bounding box
        let nextHeading = v.heading;
        if (nextPos.lat > 18 || nextPos.lat < -10 || nextPos.lon > 95 || nextPos.lon < 52) {
          nextHeading = (v.heading + 180) % 360;
        }

        ingestAISMessage({
          mmsi: v.mmsi,
          latitude: nextPos.lat,
          longitude: nextPos.lon,
          speed: v.speed,
          heading: nextHeading,
          messageType: 'PositionReport',
          source: 'SimulatedAIS',
          timestamp: nowIso,
        });
      } else if (v.status === 'signal_gap' && speedMultiplier > 1 && v.verification_deadline) {
        // If user chose accelerated demo speed in Settings, advance countdown proportionally
        const extraMs = (speedMultiplier - 1) * 3000;
        const adjustedDeadline = new Date(
          new Date(v.verification_deadline).getTime() - extraMs
        ).toISOString();
        db.prepare('UPDATE vessels SET verification_deadline = ? WHERE mmsi = ?').run(
          adjustedDeadline,
          v.mmsi
        );
      }
    }

    evaluateTimersAndGhostTracks();
    this.tickCount += 1;
    this.lastTickAt = nowIso;
  }

  /**
   * Scenario 2 / 3: Trigger an AIS Signal Gap on a target or next available normal vessel.
   * Optionally allow fast-forwarding timer expiry for instant dark-vessel demo.
   */
  triggerAisGap(mmsi?: string, fastExpire = false): { ok: boolean; vessel?: VesselRow } {
    const db = getDb();
    let target: VesselRow | undefined;

    if (mmsi) {
      target = db.prepare('SELECT * FROM vessels WHERE mmsi = ?').get(mmsi) as VesselRow | undefined;
    } else {
      target = db
        .prepare(`SELECT * FROM vessels WHERE status = 'normal' ORDER BY mmsi ASC LIMIT 1`)
        .get() as VesselRow | undefined;
    }

    if (!target) return { ok: false };

    startSignalGap(target.mmsi, fastExpire ? 1 : undefined);
    if (fastExpire) {
      // Force verification deadline slightly in the past so GhostTrack computes immediately
      const pastIso = new Date(Date.now() - 1000).toISOString();
      const gapStartIso = new Date(Date.now() - 190_000).toISOString();
      db.prepare(
        'UPDATE vessels SET gap_started_at = ?, verification_deadline = ? WHERE mmsi = ?'
      ).run(gapStartIso, pastIso, target.mmsi);
      evaluateTimersAndGhostTracks();
    }

    const updated = db
      .prepare('SELECT * FROM vessels WHERE mmsi = ?')
      .get(target.mmsi) as unknown as VesselRow;
    return { ok: true, vessel: updated };
  }

  /**
   * Scenario 4: Restore AIS signal on a vessel currently in signal_gap, dark_vessel, or mayday.
   */
  restoreSignal(mmsi?: string): { ok: boolean; vessel?: VesselRow } {
    const db = getDb();
    let target: VesselRow | undefined;

    if (mmsi) {
      target = db.prepare('SELECT * FROM vessels WHERE mmsi = ?').get(mmsi) as VesselRow | undefined;
    } else {
      target = db
        .prepare(
          `SELECT * FROM vessels WHERE status IN ('signal_gap', 'dark_vessel', 'mayday') ORDER BY CASE status WHEN 'signal_gap' THEN 1 WHEN 'dark_vessel' THEN 2 ELSE 3 END LIMIT 1`
        )
        .get() as VesselRow | undefined;
    }

    if (!target) return { ok: false };

    if (target.status === 'mayday') {
      db.prepare(
        `UPDATE vessels SET status = 'cleared', mayday_verified = 0, updated_at = ? WHERE mmsi = ?`
      ).run(new Date().toISOString(), target.mmsi);
      createAlert({
        mmsi: target.mmsi,
        vesselName: target.name,
        alertType: 'SIGNAL_RECOVERED',
        severity: 'low',
        latitude: target.latitude,
        longitude: target.longitude,
        recommendedAction: 'Mayday situation stabilized and normal AIS reporting resumed. Marked Cleared.',
      });
    } else {
      // Shift position slightly along heading to simulate reappearance after gap
      const nextPos = projectPosition(target.latitude, target.longitude, target.heading, 0.8);
      ingestAISMessage({
        mmsi: target.mmsi,
        latitude: nextPos.lat,
        longitude: nextPos.lon,
        speed: target.speed,
        heading: target.heading,
        messageType: 'PositionReport',
        source: 'SimulatedAIS',
      });
    }

    const updated = db
      .prepare('SELECT * FROM vessels WHERE mmsi = ?')
      .get(target.mmsi) as unknown as VesselRow;
    return { ok: true, vessel: updated };
  }

  /**
   * Scenario 5: Trigger a verified simulated Mayday event.
   */
  triggerMayday(mmsi?: string): { ok: boolean; vessel?: VesselRow } {
    const db = getDb();
    let target: VesselRow | undefined;

    if (mmsi) {
      target = db.prepare('SELECT * FROM vessels WHERE mmsi = ?').get(mmsi) as VesselRow | undefined;
    } else {
      target = db
        .prepare(`SELECT * FROM vessels WHERE status = 'normal' ORDER BY mmsi DESC LIMIT 1`)
        .get() as VesselRow | undefined;
    }

    if (!target) return { ok: false };
    triggerMaydayForVessel(target.mmsi);
    const updated = db
      .prepare('SELECT * FROM vessels WHERE mmsi = ?')
      .get(target.mmsi) as unknown as VesselRow;
    return { ok: true, vessel: updated };
  }

  /**
   * Scenario 6: Route/place a fishing vessel inside a Marine Protected Area to trigger MPA alert.
   */
  triggerProtectedAreaEvent(mmsi?: string): { ok: boolean; vessel?: VesselRow; areaName?: string } {
    const db = getDb();
    const area = db
      .prepare('SELECT * FROM protected_areas WHERE id = ?')
      .get('MPA-01') as { id: string; name: string; center_lat: number; center_lon: number } | undefined;

    let target: VesselRow | undefined;
    if (mmsi) {
      target = db.prepare('SELECT * FROM vessels WHERE mmsi = ?').get(mmsi) as VesselRow | undefined;
    } else {
      target = db
        .prepare(
          `SELECT * FROM vessels WHERE status = 'normal' AND (vessel_type LIKE '%Fishing%' OR vessel_type LIKE '%Trawler%' OR vessel_type LIKE '%Longliner%' OR vessel_type LIKE '%Seiner%') LIMIT 1`
        )
        .get() as VesselRow | undefined;
      if (!target) {
        target = db
          .prepare(`SELECT * FROM vessels WHERE status = 'normal' LIMIT 1`)
          .get() as VesselRow | undefined;
      }
    }

    if (!target || !area) return { ok: false };

    const lat = Number((area.center_lat + 0.12).toFixed(4));
    const lon = Number((area.center_lon - 0.15).toFixed(4));

    ingestAISMessage({
      mmsi: target.mmsi,
      latitude: lat,
      longitude: lon,
      speed: target.speed,
      heading: target.heading,
      messageType: 'PositionReport',
      source: 'SimulatedAIS',
    });

    createAlert({
      mmsi: target.mmsi,
      vesselName: target.name,
      alertType: 'PROTECTED_AREA',
      severity: 'high',
      latitude: lat,
      longitude: lon,
      recommendedAction: `Vessel entered ${area.name}. Verify commercial fishing authorization or notify regional fisheries monitor.`,
      notes: 'Simulated Marine Protected Area boundary incursion event.',
    });

    const updated = db
      .prepare('SELECT * FROM vessels WHERE mmsi = ?')
      .get(target.mmsi) as unknown as VesselRow;
    return { ok: true, vessel: updated, areaName: area.name };
  }
}

export const simulator = new SimulationController();
