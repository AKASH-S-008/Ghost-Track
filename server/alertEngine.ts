/**
 * GhostTrack Alert Management Engine
 * Handles alert generation, human-verification labeling, operator review/resolution,
 * and demonstration notification adapter hooks.
 */

import {
  AlertSeverity,
  AlertType,
  AuthorityNotificationAdapter,
} from './config.ts';
import { getDb } from './database.ts';

class DemoNotificationAdapter implements AuthorityNotificationAdapter {
  readonly mode = 'demonstration' as const;

  notify(payload: {
    alertCode: string;
    mmsi: string;
    vesselName: string;
    alertType: AlertType;
    severity: AlertSeverity;
    summary: string;
  }): void {
    // Demonstration mode: strictly internal event log, never dispatches to real authorities.
    console.log(
      `[GhostTrack Demo Alert] ${payload.alertCode} | ${payload.alertType} (${payload.severity}) | ${payload.vesselName} [${payload.mmsi}]`
    );
  }
}

export const notificationAdapter: AuthorityNotificationAdapter =
  new DemoNotificationAdapter();

function generateAlertCode(): string {
  const db = getDb();
  const row = db
    .prepare('SELECT COALESCE(MAX(id), 0) as maxId FROM alerts')
    .get() as { maxId: number };
  const nextNum = 1001 + row.maxId;
  return `ALT-${nextNum}`;
}

export function createAlert(params: {
  mmsi: string;
  vesselName: string;
  alertType: AlertType;
  severity: AlertSeverity;
  latitude: number;
  longitude: number;
  recommendedAction: string;
  notes?: string;
}): number {
  const db = getDb();
  const nowIso = new Date().toISOString();

  // Prevent duplicate open alerts of identical type for the same vessel
  const existing = db
    .prepare(
      `SELECT id FROM alerts WHERE mmsi = ? AND alert_type = ? AND status = 'open' ORDER BY id DESC LIMIT 1`
    )
    .get(params.mmsi, params.alertType) as { id: number } | undefined;

  if (existing) {
    return existing.id;
  }

  const alertCode = generateAlertCode();
  const result = db
    .prepare(`
      INSERT INTO alerts (
        alert_code, mmsi, vessel_name, alert_type, severity, latitude, longitude,
        detected_at, status, recommended_action, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)
    `)
    .run(
      alertCode,
      params.mmsi,
      params.vesselName,
      params.alertType,
      params.severity,
      Number(params.latitude.toFixed(4)),
      Number(params.longitude.toFixed(4)),
      nowIso,
      params.recommendedAction,
      params.notes ?? 'Suspected incident requiring human verification (Simulation Mode).'
    );

  notificationAdapter.notify({
    alertCode,
    mmsi: params.mmsi,
    vesselName: params.vesselName,
    alertType: params.alertType,
    severity: params.severity,
    summary: params.recommendedAction,
  });

  return Number(result.lastInsertRowid);
}

export function markAlertReviewed(alertId: number, notes?: string): boolean {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(`
      UPDATE alerts
      SET status = CASE WHEN status = 'resolved' THEN 'resolved' ELSE 'reviewed' END,
          reviewed_at = COALESCE(reviewed_at, ?),
          notes = COALESCE(?, notes)
      WHERE id = ?
    `)
    .run(nowIso, notes ?? null, alertId);
  return res.changes > 0;
}

export function markAlertResolved(alertId: number, notes?: string): boolean {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(`
      UPDATE alerts
      SET status = 'resolved',
          reviewed_at = COALESCE(reviewed_at, ?),
          resolved_at = ?,
          notes = COALESCE(?, notes)
      WHERE id = ?
    `)
    .run(nowIso, nowIso, notes ?? null, alertId);
  return res.changes > 0;
}
