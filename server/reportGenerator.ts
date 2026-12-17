/**
 * GhostTrack Incident PDF Report Generator
 * Uses PDFKit to produce clean, downloadable incident intelligence briefs
 * with GhostTrack branding, coordinate estimates, and human-verification disclaimers.
 */

import PDFDocument from 'pdfkit';
import { getDb } from './database.ts';
import { getPatrolRecommendations } from './patrolManager.ts';

export interface IncidentRecord {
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
  summary: string;
  created_at: string;
  closed_at: string | null;
}

export function createOrFetchIncidentForVessel(mmsi: string): IncidentRecord | null {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM incidents WHERE mmsi = ? ORDER BY id DESC LIMIT 1')
    .get(mmsi) as IncidentRecord | undefined;

  if (existing) {
    return existing;
  }

  const vessel = db.prepare('SELECT * FROM vessels WHERE mmsi = ?').get(mmsi) as
    | {
        mmsi: string;
        name: string;
        status: string;
        latitude: number;
        longitude: number;
        gap_started_at: string | null;
        last_ais_message: string;
      }
    | undefined;
  if (!vessel) return null;

  const track = db
    .prepare('SELECT * FROM ghost_tracks WHERE mmsi = ? ORDER BY id DESC LIMIT 1')
    .get(mmsi) as
    | {
        predicted_lat: number;
        predicted_lon: number;
        uncertainty_radius_nm: number;
        elapsed_seconds: number;
      }
    | undefined;

  const targetLat = track?.predicted_lat ?? vessel.latitude;
  const targetLon = track?.predicted_lon ?? vessel.longitude;
  const patrols = getPatrolRecommendations(targetLat, targetLon);
  const nearest = patrols.find((p) => p.is_recommended) ?? patrols[0];

  const countRow = db
    .prepare('SELECT COUNT(*) as c FROM incidents')
    .get() as { c: number };
  const code = `INC-2026-${String(countRow.c + 1).padStart(3, '0')}`;
  const nowIso = new Date().toISOString();

  const res = db
    .prepare(`
      INSERT INTO incidents (
        incident_code, mmsi, vessel_name, incident_type, status, gap_duration_sec,
        last_lat, last_lon, predicted_lat, predicted_lon, uncertainty_nm,
        recommended_patrol_id, patrol_distance_nm, summary, created_at
      ) VALUES (?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      code,
      vessel.mmsi,
      vessel.name,
      vessel.status === 'dark_vessel'
        ? 'Suspected Dark Vessel'
        : vessel.status === 'mayday'
        ? 'Verified Mayday Distress'
        : 'Operator Surveillance Brief',
      track?.elapsed_seconds ?? 0,
      vessel.latitude,
      vessel.longitude,
      track?.predicted_lat ?? null,
      track?.predicted_lon ?? null,
      track?.uncertainty_radius_nm ?? null,
      nearest?.id ?? null,
      nearest?.distance_nm ?? null,
      `Incident report generated for ${vessel.name} (${vessel.mmsi}). Pending human operator verification.`,
      nowIso
    );

  return db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(Number(res.lastInsertRowid)) as unknown as IncidentRecord;
}

export function buildIncidentPdfBuffer(incidentId: number): Promise<{
  buffer: Buffer;
  filename: string;
} | null> {
  const db = getDb();
  const incident = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(incidentId) as IncidentRecord | undefined;

  if (!incident) return Promise.resolve(null);

  const vessel = db
    .prepare('SELECT * FROM vessels WHERE mmsi = ?')
    .get(incident.mmsi) as
    | {
        mmsi: string;
        name: string;
        vessel_type: string;
        flag_country: string;
        speed: number;
        heading: number;
        last_ais_message: string;
        status: string;
      }
    | undefined;

  const alerts = db
    .prepare('SELECT * FROM alerts WHERE mmsi = ? ORDER BY detected_at DESC LIMIT 8')
    .all(incident.mmsi) as Array<{
    alert_code: string;
    alert_type: string;
    severity: string;
    status: string;
    detected_at: string;
    recommended_action: string;
  }>;

  const patrol = incident.recommended_patrol_id
    ? (db
        .prepare('SELECT * FROM patrol_units WHERE id = ?')
        .get(incident.recommended_patrol_id) as
        | { name: string; patrol_code: string; home_port: string; speed_knots: number }
        | undefined)
    : undefined;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => {
      resolve({
        buffer: Buffer.concat(chunks),
        filename: `${incident.incident_code}_${incident.mmsi}.pdf`,
      });
    });
    doc.on('error', reject);

    // Header Banner
    doc
      .rect(0, 0, doc.page.width, 86)
      .fill('#0B1322');

    doc
      .fillColor('#22D3EE')
      .fontSize(20)
      .font('Helvetica-Bold')
      .text('GhostTrack Maritime Surveillance', 48, 24);

    doc
      .fillColor('#CBD5E1')
      .fontSize(10)
      .font('Helvetica')
      .text('Finding Vessels That Go Dark.  |  Team VISION AQUA  |  UN SDG 14: Life Below Water', 48, 52);

    doc.moveDown(3);

    // Title & Disclaimer
    doc
      .fillColor('#0F172A')
      .fontSize(15)
      .font('Helvetica-Bold')
      .text(`Incident Intelligence Report: ${incident.incident_code}`, 48, 108);

    doc
      .fillColor('#475569')
      .fontSize(9.5)
      .font('Helvetica')
      .text(
        'NOTICE: Generated from GhostTrack demonstration/surveillance records. Missing AIS transmissions may result from technical malfunction or signal loss and require human verification prior to any maritime action.',
        48,
        130,
        { width: 500 }
      );

    let y = 172;
    const drawSectionHeader = (title: string) => {
      doc
        .moveTo(48, y)
        .lineTo(547, y)
        .strokeColor('#CBD5E1')
        .lineWidth(0.75)
        .stroke();
      y += 8;
      doc
        .fillColor('#0E7490')
        .fontSize(11)
        .font('Helvetica-Bold')
        .text(title, 48, y);
      y += 18;
    };

    const drawRow = (label: string, value: string) => {
      doc
        .fillColor('#475569')
        .fontSize(9.5)
        .font('Helvetica-Bold')
        .text(label, 48, y, { width: 170 });
      doc
        .fillColor('#0F172A')
        .fontSize(9.5)
        .font('Helvetica')
        .text(value, 224, y, { width: 320 });
      y += 16;
    };

    drawSectionHeader('1. Vessel & Incident Metadata');
    drawRow('Incident ID:', incident.incident_code);
    drawRow('Incident Classification:', incident.incident_type);
    drawRow('Operator Review Status:', incident.status.toUpperCase());
    drawRow('Vessel Name:', vessel?.name ?? incident.vessel_name);
    drawRow('MMSI Identifier:', incident.mmsi);
    drawRow('Vessel Type / Flag:', `${vessel?.vessel_type ?? 'Unknown'} / ${vessel?.flag_country ?? 'Unknown'}`);
    drawRow('Report Generated (UTC):', new Date().toISOString());

    y += 8;
    drawSectionHeader('2. Last Confirmed AIS Telemetry');
    drawRow('Last Known Coordinates:', `${incident.last_lat.toFixed(4)} deg, ${incident.last_lon.toFixed(4)} deg`);
    drawRow('Last Speed / Heading:', `${vessel?.speed ?? '--'} knots / ${vessel?.heading ?? '--'} deg`);
    drawRow('Last AIS Message (UTC):', vessel?.last_ais_message ?? incident.created_at);
    drawRow('Signal Gap Duration:', `${incident.gap_duration_sec} seconds (${Math.round(incident.gap_duration_sec / 60)} min)`);

    y += 8;
    drawSectionHeader('3. Dead-Reckoning Estimate (Unverified Projection)');
    if (incident.predicted_lat !== null && incident.predicted_lon !== null) {
      drawRow(
        'Estimated Coordinates:',
        `${incident.predicted_lat.toFixed(4)} deg, ${incident.predicted_lon.toFixed(4)} deg (ESTIMATE ONLY)`
      );
      drawRow(
        'Uncertainty Radius:',
        `${incident.uncertainty_nm ?? '--'} nautical miles`
      );
    } else {
      drawRow('Estimated Coordinates:', 'Not applicable (AIS signal active or cleared)');
    }

    y += 8;
    drawSectionHeader('4. Patrol Recommendation (Human Authorization Required)');
    if (patrol) {
      drawRow('Nearest Available Unit:', `${patrol.name} (${patrol.patrol_code})`);
      drawRow('Home Port / Max Speed:', `${patrol.home_port} / ${patrol.speed_knots} knots`);
      drawRow('Calculated Distance:', `${incident.patrol_distance_nm ?? '--'} nautical miles`);
    } else {
      drawRow('Nearest Available Unit:', 'No patrol unit assigned');
    }

    y += 8;
    drawSectionHeader('5. Alert History & Operator Notes');
    if (alerts.length === 0) {
      drawRow('Recorded Alerts:', 'No alerts logged for this vessel.');
    } else {
      for (const a of alerts.slice(0, 5)) {
        if (y > 730) {
          doc.addPage();
          y = 48;
        }
        doc
          .fillColor('#0F172A')
          .fontSize(9)
          .font('Helvetica-Bold')
          .text(`${a.alert_code} · ${a.alert_type} (${a.severity.toUpperCase()}) · ${a.status}`, 48, y);
        y += 13;
        doc
          .fillColor('#334155')
          .fontSize(8.5)
          .font('Helvetica')
          .text(`${a.detected_at} — ${a.recommended_action}`, 56, y, { width: 490 });
        y += 22;
      }
    }

    doc
      .fillColor('#64748B')
      .fontSize(8)
      .font('Helvetica')
      .text(
        'GhostTrack Maritime Intelligence Platform · Team VISION AQUA · Demonstration Report',
        48,
        doc.page.height - 42,
        { align: 'center', width: doc.page.width - 96 }
      );

    doc.end();
  });
}
