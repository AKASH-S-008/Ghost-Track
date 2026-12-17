/**
 * GhostTrack Express Server & REST API
 * Serves all backend REST endpoints, manages the simulation loop,
 * and mounts Vite middleware in development or static dist/ in production on port 3000.
 */

import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  activeAISAdapter,
  ingestAISMessage,
  VesselRow,
} from './server/aisMonitor.ts';
import {
  markAlertResolved,
  markAlertReviewed,
  notificationAdapter,
} from './server/alertEngine.ts';
import { DEFAULT_SETTINGS } from './server/config.ts';
import { getDb } from './server/database.ts';
import { getPatrolRecommendations } from './server/patrolManager.ts';
import {
  buildIncidentPdfBuffer,
  createOrFetchIncidentForVessel,
} from './server/reportGenerator.ts';
import { simulator } from './server/simulator.ts';

async function bootstrapServer() {
  // Initialize SQLite database and start simulation loop
  const db = getDb();
  simulator.startLoop();

  const app = express();
  app.use(express.json());

  // ---------------------------------------------------------------------------
  // 1. Dashboard & System Status Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/dashboard', (_req, res) => {
    const vessels = db.prepare('SELECT * FROM vessels').all() as unknown as VesselRow[];
    const counts = {
      total: vessels.length,
      normal: vessels.filter((v) => v.status === 'normal').length,
      signal_gap: vessels.filter((v) => v.status === 'signal_gap').length,
      dark_vessel: vessels.filter((v) => v.status === 'dark_vessel').length,
      mayday: vessels.filter((v) => v.status === 'mayday').length,
      cleared: vessels.filter((v) => v.status === 'cleared').length,
    };

    const patrolStats = db
      .prepare(
        `SELECT COUNT(*) as total, SUM(CASE WHEN availability = 'available' THEN 1 ELSE 0 END) as available FROM patrol_units`
      )
      .get() as { total: number; available: number };

    const recentAlerts = db
      .prepare('SELECT * FROM alerts ORDER BY detected_at DESC, id DESC LIMIT 6')
      .all();

    const activityFeed = db
      .prepare(
        `SELECT id, mmsi, latitude, longitude, speed, message_type, source, received_at
         FROM ais_messages ORDER BY received_at DESC, id DESC LIMIT 12`
      )
      .all();

    const activeGaps = vessels
      .filter((v) => v.status === 'signal_gap')
      .map((v) => ({
        mmsi: v.mmsi,
        name: v.name,
        gap_started_at: v.gap_started_at,
        verification_deadline: v.verification_deadline,
        remaining_seconds: v.verification_deadline
          ? Math.max(0, Math.round((new Date(v.verification_deadline).getTime() - Date.now()) / 1000))
          : 0,
      }));

    res.json({
      stats: {
        ...counts,
        active_patrols: patrolStats.available ?? 0,
        total_patrols: patrolStats.total ?? 0,
      },
      recent_alerts: recentAlerts,
      activity_feed: activityFeed,
      active_gaps: activeGaps,
      system: {
        ais_provider: activeAISAdapter.providerName,
        is_simulated: activeAISAdapter.isSimulated,
        simulation_running: simulator.isRunning(),
        last_update: simulator.getLastTickAt(),
        tick_count: simulator.getTickCount(),
        health: 'Operational',
      },
    });
  });

  app.get('/api/system-status', (_req, res) => {
    res.json({
      status: 'Operational',
      ais_provider: activeAISAdapter.providerName,
      is_simulated: activeAISAdapter.isSimulated,
      notification_mode: notificationAdapter.mode,
      simulation_running: simulator.isRunning(),
      last_update: simulator.getLastTickAt(),
      tick_count: simulator.getTickCount(),
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Vessel Registry & Telemetry Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/vessels', (req, res) => {
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const status = String(req.query.status ?? 'all').trim();
    const sort = String(req.query.sort ?? 'name').trim();

    let orderClause = 'name ASC';
    if (sort === 'speed_desc') orderClause = 'speed DESC';
    if (sort === 'speed_asc') orderClause = 'speed ASC';
    if (sort === 'recent') orderClause = 'last_ais_message DESC';

    const rows = db
      .prepare(`SELECT * FROM vessels ORDER BY ${orderClause}`)
      .all() as unknown as VesselRow[];

    const filtered = rows.filter((v) => {
      const matchesStatus = status === 'all' || v.status === status;
      const matchesSearch =
        !search ||
        v.mmsi.toLowerCase().includes(search) ||
        v.name.toLowerCase().includes(search) ||
        v.flag_country.toLowerCase().includes(search) ||
        v.vessel_type.toLowerCase().includes(search);
      return matchesStatus && matchesSearch;
    });

    res.json({ vessels: filtered });
  });

  app.get('/api/vessels/:mmsi', (req, res) => {
    const mmsi = req.params.mmsi;
    const vessel = db
      .prepare('SELECT * FROM vessels WHERE mmsi = ?')
      .get(mmsi) as VesselRow | undefined;

    if (!vessel) {
      res.status(404).json({ error: 'Vessel not found' });
      return;
    }

    const history = db
      .prepare(
        'SELECT * FROM ais_messages WHERE mmsi = ? ORDER BY received_at DESC, id DESC LIMIT 20'
      )
      .all(mmsi);

    const ghostTrack = db
      .prepare('SELECT * FROM ghost_tracks WHERE mmsi = ? ORDER BY id DESC LIMIT 1')
      .get(mmsi) as
      | {
          id: number;
          mmsi: string;
          last_lat: number;
          last_lon: number;
          speed_knots: number;
          heading_deg: number;
          elapsed_seconds: number;
          predicted_lat: number;
          predicted_lon: number;
          uncertainty_radius_nm: number;
          path_json: string;
          created_at: string;
        }
      | undefined;

    const alerts = db
      .prepare('SELECT * FROM alerts WHERE mmsi = ? ORDER BY detected_at DESC, id DESC')
      .all(mmsi);

    const targetLat = ghostTrack?.predicted_lat ?? vessel.latitude;
    const targetLon = ghostTrack?.predicted_lon ?? vessel.longitude;
    const nearbyPatrols = getPatrolRecommendations(targetLat, targetLon);

    res.json({
      vessel,
      history,
      ghost_track: ghostTrack
        ? { ...ghostTrack, waypoints: JSON.parse(ghostTrack.path_json) }
        : null,
      alerts,
      nearby_patrols: nearbyPatrols,
    });
  });

  app.post('/api/ais/ingest', (req, res) => {
    const result = ingestAISMessage(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ success: true, recovered: Boolean(result.recovered) });
  });

  // ---------------------------------------------------------------------------
  // 3. Ghost Tracks, Protected Areas & Patrols Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/ghost-tracks', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT gt.*, v.name as vessel_name, v.flag_country, v.vessel_type, v.status as vessel_status
         FROM ghost_tracks gt
         JOIN vessels v ON v.mmsi = gt.mmsi
         ORDER BY gt.created_at DESC`
      )
      .all() as Array<Record<string, unknown> & { path_json: string }>;

    const tracks = rows.map((r) => ({
      ...r,
      waypoints: JSON.parse(r.path_json),
      disclaimer:
        'Estimated dead-reckoning track based on last known course and speed. Not a confirmed vessel position.',
    }));
    res.json({ ghost_tracks: tracks });
  });

  app.get('/api/protected-areas', (_req, res) => {
    const rows = db.prepare('SELECT * FROM protected_areas').all() as Array<
      Record<string, unknown> & { polygon_json: string }
    >;
    res.json({
      protected_areas: rows.map((a) => ({
        ...a,
        polygon: JSON.parse(a.polygon_json),
      })),
    });
  });

  app.get('/api/patrols', (req, res) => {
    const mmsi = req.query.mmsi ? String(req.query.mmsi) : undefined;
    let lat = req.query.lat ? Number(req.query.lat) : undefined;
    let lon = req.query.lon ? Number(req.query.lon) : undefined;

    if (mmsi) {
      const gt = db
        .prepare('SELECT predicted_lat, predicted_lon FROM ghost_tracks WHERE mmsi = ? ORDER BY id DESC LIMIT 1')
        .get(mmsi) as { predicted_lat: number; predicted_lon: number } | undefined;
      if (gt) {
        lat = gt.predicted_lat;
        lon = gt.predicted_lon;
      } else {
        const vessel = db
          .prepare('SELECT latitude, longitude FROM vessels WHERE mmsi = ?')
          .get(mmsi) as { latitude: number; longitude: number } | undefined;
        if (vessel) {
          lat = vessel.latitude;
          lon = vessel.longitude;
        }
      }
    }

    const patrols = getPatrolRecommendations(
      Number.isFinite(lat) ? lat : undefined,
      Number.isFinite(lon) ? lon : undefined
    );
    res.json({
      patrols,
      disclaimer: 'Patrol recommendations require human operator authorization.',
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Alerts Management Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/alerts', (req, res) => {
    const status = String(req.query.status ?? 'all');
    const severity = String(req.query.severity ?? 'all');
    const rows = db
      .prepare('SELECT * FROM alerts ORDER BY detected_at DESC, id DESC')
      .all() as Array<{ status: string; severity: string } & Record<string, unknown>>;

    const filtered = rows.filter((a) => {
      const matchStatus = status === 'all' || a.status === status;
      const matchSev = severity === 'all' || a.severity === severity;
      return matchStatus && matchSev;
    });

    res.json({ alerts: filtered });
  });

  app.post('/api/alerts/:id/review', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid alert ID' });
      return;
    }
    const notes = typeof req.body?.notes === 'string' ? req.body.notes : undefined;
    const ok = markAlertReviewed(id, notes);
    if (!ok) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }
    res.json({ success: true });
  });

  app.post('/api/alerts/:id/resolve', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid alert ID' });
      return;
    }
    const notes = typeof req.body?.notes === 'string' ? req.body.notes : undefined;
    const ok = markAlertResolved(id, notes);
    if (!ok) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }
    res.json({ success: true });
  });

  // ---------------------------------------------------------------------------
  // 5. Analytics, Incidents & PDF Reports Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/analytics', (_req, res) => {
    const vessels = db.prepare('SELECT * FROM vessels').all() as unknown as VesselRow[];
    const alerts = db.prepare('SELECT * FROM alerts').all() as Array<{
      alert_type: string;
      severity: string;
      status: string;
      detected_at: string;
    }>;
    const incidents = db.prepare('SELECT * FROM incidents').all() as Array<{
      incident_type: string;
      status: string;
      created_at: string;
    }>;
    const patrols = db.prepare('SELECT * FROM patrol_units').all() as Array<{
      name: string;
      availability: string;
      speed_knots: number;
    }>;

    const statusDistribution = {
      normal: vessels.filter((v) => v.status === 'normal').length,
      signal_gap: vessels.filter((v) => v.status === 'signal_gap').length,
      dark_vessel: vessels.filter((v) => v.status === 'dark_vessel').length,
      mayday: vessels.filter((v) => v.status === 'mayday').length,
      cleared: vessels.filter((v) => v.status === 'cleared').length,
    };

    const alertBreakdown = {
      AIS_GAP: alerts.filter((a) => a.alert_type === 'AIS_GAP').length,
      DARK_VESSEL: alerts.filter((a) => a.alert_type === 'DARK_VESSEL').length,
      PROTECTED_AREA: alerts.filter((a) => a.alert_type === 'PROTECTED_AREA').length,
      SIGNAL_RECOVERED: alerts.filter((a) => a.alert_type === 'SIGNAL_RECOVERED').length,
      MAYDAY_VERIFIED: alerts.filter((a) => a.alert_type === 'MAYDAY_VERIFIED').length,
    };

    // Deterministic 7-day baseline trend augmented with today's live SQLite counts
    const todayAlerts = alerts.length;
    const todayGaps = alerts.filter(
      (a) => a.alert_type === 'AIS_GAP' || a.alert_type === 'DARK_VESSEL'
    ).length;

    const dailyTrends = [
      { day: 'Day -6', ais_gaps: 3, dark_vessels: 1, cleared: 2 },
      { day: 'Day -5', ais_gaps: 4, dark_vessels: 2, cleared: 2 },
      { day: 'Day -4', ais_gaps: 2, dark_vessels: 1, cleared: 1 },
      { day: 'Day -3', ais_gaps: 5, dark_vessels: 2, cleared: 3 },
      { day: 'Day -2', ais_gaps: 3, dark_vessels: 1, cleared: 2 },
      { day: 'Day -1', ais_gaps: 4, dark_vessels: 2, cleared: 3 },
      {
        day: 'Today (Live)',
        ais_gaps: todayGaps,
        dark_vessels: statusDistribution.dark_vessel,
        cleared: statusDistribution.cleared + incidents.filter((i) => i.status === 'resolved').length,
      },
    ];

    res.json({
      is_simulated: true,
      summary: {
        total_monitored: vessels.length,
        ais_gaps: statusDistribution.signal_gap + alertBreakdown.AIS_GAP,
        suspected_dark_vessels: statusDistribution.dark_vessel,
        cleared_incidents:
          incidents.filter((i) => i.status === 'resolved').length + statusDistribution.cleared,
        protected_area_incidents: alertBreakdown.PROTECTED_AREA,
        total_alerts: todayAlerts,
      },
      status_distribution: statusDistribution,
      alert_breakdown: alertBreakdown,
      daily_trends: dailyTrends,
      patrol_readiness: patrols.map((p) => ({
        name: p.name.split(' (')[0],
        availability: p.availability,
        speed_knots: p.speed_knots,
      })),
    });
  });

  app.get('/api/incidents', (_req, res) => {
    const incidents = db
      .prepare(
        `SELECT inc.*, p.name as patrol_name, v.flag_country, v.vessel_type, v.speed, v.heading, v.last_ais_message
         FROM incidents inc
         LEFT JOIN patrol_units p ON p.id = inc.recommended_patrol_id
         LEFT JOIN vessels v ON v.mmsi = inc.mmsi
         ORDER BY inc.created_at DESC, inc.id DESC`
      )
      .all();
    res.json({ incidents });
  });

  app.post('/api/reports/generate', (req, res) => {
    const mmsi = typeof req.body?.mmsi === 'string' ? req.body.mmsi.trim() : '';
    const incidentId = req.body?.incidentId ? Number(req.body.incidentId) : undefined;

    if (incidentId) {
      const inc = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId);
      if (!inc) {
        res.status(404).json({ error: 'Incident not found' });
        return;
      }
      res.json({
        incident: inc,
        pdf_url: `/api/reports/${incidentId}/pdf`,
      });
      return;
    }

    if (!mmsi) {
      res.status(400).json({ error: 'Provide either mmsi or incidentId.' });
      return;
    }

    const incident = createOrFetchIncidentForVessel(mmsi);
    if (!incident) {
      res.status(404).json({ error: 'Vessel not found' });
      return;
    }

    res.json({
      incident,
      pdf_url: `/api/reports/${incident.id}/pdf`,
    });
  });

  app.get('/api/reports/:id/pdf', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid incident ID' });
      return;
    }

    try {
      const pdf = await buildIncidentPdfBuffer(id);
      if (!pdf) {
        res.status(404).json({ error: 'Incident not found' });
        return;
      }
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${pdf.filename}"`);
      res.send(pdf.buffer);
    } catch (err) {
      console.error('PDF generation failed:', err);
      res.status(500).json({ error: 'Failed to generate PDF report' });
    }
  });

  // ---------------------------------------------------------------------------
  // 6. Settings Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/settings', (_req, res) => {
    const rows = db.prepare('SELECT key, value FROM system_settings').all() as Array<{
      key: string;
      value: string;
    }>;
    const settings: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const r of rows) {
      settings[r.key] = r.value;
    }
    res.json({ settings });
  });

  app.post('/api/settings', (req, res) => {
    const incoming = req.body?.settings;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Invalid settings payload' });
      return;
    }
    const nowIso = new Date().toISOString();
    const upsert = db.prepare(
      `INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    );

    for (const [key, val] of Object.entries(incoming)) {
      if (key in DEFAULT_SETTINGS) {
        upsert.run(key, String(val), nowIso);
      }
    }

    const rows = db.prepare('SELECT key, value FROM system_settings').all() as Array<{
      key: string;
      value: string;
    }>;
    const updated: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const r of rows) updated[r.key] = r.value;
    res.json({ settings: updated });
  });

  // ---------------------------------------------------------------------------
  // 7. Demonstration Control Endpoints
  // ---------------------------------------------------------------------------
  app.post('/api/simulation/start', (_req, res) => {
    simulator.start();
    res.json({ success: true, running: true });
  });

  app.post('/api/simulation/pause', (_req, res) => {
    simulator.pause();
    res.json({ success: true, running: false });
  });

  app.post('/api/simulation/reset', (_req, res) => {
    simulator.reset();
    res.json({ success: true, running: simulator.isRunning() });
  });

  app.post('/api/simulation/trigger-gap', (req, res) => {
    const mmsi = typeof req.body?.mmsi === 'string' ? req.body.mmsi : undefined;
    const fastExpire = Boolean(req.body?.fastExpire);
    const result = simulator.triggerAisGap(mmsi, fastExpire);
    if (!result.ok) {
      res.status(404).json({ error: 'No eligible normal vessel found for gap simulation.' });
      return;
    }
    res.json({ success: true, vessel: result.vessel });
  });

  app.post('/api/simulation/trigger-mayday', (req, res) => {
    const mmsi = typeof req.body?.mmsi === 'string' ? req.body.mmsi : undefined;
    const result = simulator.triggerMayday(mmsi);
    if (!result.ok) {
      res.status(404).json({ error: 'No eligible vessel found for Mayday simulation.' });
      return;
    }
    res.json({ success: true, vessel: result.vessel });
  });

  app.post('/api/simulation/restore-signal', (req, res) => {
    const mmsi = typeof req.body?.mmsi === 'string' ? req.body.mmsi : undefined;
    const result = simulator.restoreSignal(mmsi);
    if (!result.ok) {
      res.status(404).json({ error: 'No vessel with an active gap, dark status, or Mayday found.' });
      return;
    }
    res.json({ success: true, vessel: result.vessel });
  });

  app.post('/api/simulation/trigger-protected-area', (req, res) => {
    const mmsi = typeof req.body?.mmsi === 'string' ? req.body.mmsi : undefined;
    const result = simulator.triggerProtectedAreaEvent(mmsi);
    if (!result.ok) {
      res.status(404).json({ error: 'No eligible vessel found for protected area simulation.' });
      return;
    }
    res.json({ success: true, vessel: result.vessel, areaName: result.areaName });
  });

  // ---------------------------------------------------------------------------
  // Vite / Static Frontend Hosting on Port 3000
  // ---------------------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GhostTrack server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrapServer().catch((err) => {
  console.error('Failed to start GhostTrack server:', err);
  process.exit(1);
});
