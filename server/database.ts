/**
 * GhostTrack SQLite Database Layer
 * Uses Node.js built-in node:sqlite (DatabaseSync) so students can run SQLite
 * with zero native compilation issues.
 */

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SETTINGS } from './config.ts';

const DB_DIR = path.resolve(process.cwd(), 'database');
const DB_PATH = path.join(DB_DIR, 'ghosttrack.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    dbInstance = new DatabaseSync(DB_PATH);
    dbInstance.exec('PRAGMA foreign_keys = ON;');
    dbInstance.exec('PRAGMA journal_mode = WAL;');
    initializeSchema(dbInstance);
    seedDatabaseIfEmpty(dbInstance);
  }
  return dbInstance;
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    -- 1. Monitored vessels table
    CREATE TABLE IF NOT EXISTS vessels (
      mmsi TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      vessel_type TEXT NOT NULL,
      flag_country TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      speed REAL NOT NULL DEFAULT 0,
      heading REAL NOT NULL DEFAULT 0,
      last_ais_message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'normal',
      expected_interval_sec INTEGER NOT NULL DEFAULT 30,
      gap_started_at TEXT,
      verification_deadline TEXT,
      mayday_verified INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    -- 2. Historical & live AIS messages
    CREATE TABLE IF NOT EXISTS ais_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mmsi TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      speed REAL NOT NULL,
      heading REAL NOT NULL,
      message_type TEXT NOT NULL DEFAULT 'PositionReport',
      source TEXT NOT NULL DEFAULT 'SimulatedAIS',
      received_at TEXT NOT NULL,
      FOREIGN KEY (mmsi) REFERENCES vessels(mmsi) ON DELETE CASCADE
    );

    -- 3. Operator alerts (always labeled as requiring human verification)
    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_code TEXT NOT NULL UNIQUE,
      mmsi TEXT NOT NULL,
      vessel_name TEXT NOT NULL,
      alert_type TEXT NOT NULL,
      severity TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      detected_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      recommended_action TEXT NOT NULL,
      notes TEXT,
      reviewed_at TEXT,
      resolved_at TEXT,
      FOREIGN KEY (mmsi) REFERENCES vessels(mmsi) ON DELETE CASCADE
    );

    -- 4. Dead-reckoning Ghost Track estimates
    CREATE TABLE IF NOT EXISTS ghost_tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mmsi TEXT NOT NULL,
      last_lat REAL NOT NULL,
      last_lon REAL NOT NULL,
      speed_knots REAL NOT NULL,
      heading_deg REAL NOT NULL,
      elapsed_seconds INTEGER NOT NULL,
      predicted_lat REAL NOT NULL,
      predicted_lon REAL NOT NULL,
      uncertainty_radius_nm REAL NOT NULL,
      path_json TEXT NOT NULL,
      is_estimate INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (mmsi) REFERENCES vessels(mmsi) ON DELETE CASCADE
    );

    -- 5. Registered coastal & naval patrol units
    CREATE TABLE IF NOT EXISTS patrol_units (
      id TEXT PRIMARY KEY,
      patrol_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      unit_type TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      speed_knots REAL NOT NULL,
      availability TEXT NOT NULL DEFAULT 'available',
      home_port TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- 6. Recorded maritime incidents & downloadable reports
    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      incident_code TEXT NOT NULL UNIQUE,
      mmsi TEXT NOT NULL,
      vessel_name TEXT NOT NULL,
      alert_id INTEGER,
      incident_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      gap_duration_sec INTEGER NOT NULL DEFAULT 0,
      last_lat REAL NOT NULL,
      last_lon REAL NOT NULL,
      predicted_lat REAL,
      predicted_lon REAL,
      uncertainty_nm REAL,
      recommended_patrol_id TEXT,
      patrol_distance_nm REAL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL,
      closed_at TEXT,
      FOREIGN KEY (mmsi) REFERENCES vessels(mmsi) ON DELETE CASCADE,
      FOREIGN KEY (alert_id) REFERENCES alerts(id) ON DELETE SET NULL,
      FOREIGN KEY (recommended_patrol_id) REFERENCES patrol_units(id) ON DELETE SET NULL
    );

    -- 7. Marine Protected Areas (supporting UN SDG 14)
    CREATE TABLE IF NOT EXISTS protected_areas (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      designation TEXT NOT NULL,
      center_lat REAL NOT NULL,
      center_lon REAL NOT NULL,
      radius_nm REAL NOT NULL,
      polygon_json TEXT NOT NULL,
      restriction_level TEXT NOT NULL,
      description TEXT NOT NULL
    );

    -- 8. Configurable system settings
    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_vessels_status ON vessels(status);
    CREATE INDEX IF NOT EXISTS idx_ais_messages_mmsi_time ON ais_messages(mmsi, received_at DESC);
    CREATE INDEX IF NOT EXISTS idx_alerts_status_time ON alerts(status, detected_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ghost_tracks_mmsi ON ghost_tracks(mmsi, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_incidents_mmsi ON incidents(mmsi, created_at DESC);
  `);
}

interface SeedVessel {
  mmsi: string;
  name: string;
  vessel_type: string;
  flag_country: string;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  status: string;
  expected_interval_sec: number;
  gapMinutesAgo?: number;
  remainingGapSec?: number;
  maydayVerified?: number;
}

export const SEED_VESSELS: SeedVessel[] = [
  {
    mmsi: '419001201',
    name: 'MV Sagar Kanya',
    vessel_type: 'Research Vessel',
    flag_country: 'India',
    latitude: 11.42,
    longitude: 74.18,
    speed: 11.5,
    heading: 158,
    status: 'normal',
    expected_interval_sec: 30,
  },
  {
    mmsi: '419002458',
    name: 'FV Matsya Varsha',
    vessel_type: 'Deep-Sea Trawler',
    flag_country: 'India',
    latitude: 8.65,
    longitude: 77.95,
    speed: 7.8,
    heading: 122,
    status: 'dark_vessel',
    expected_interval_sec: 40,
    gapMinutesAgo: 28,
  },
  {
    mmsi: '417003112',
    name: 'SLV Ruhunu Pearl',
    vessel_type: 'Fishing Longliner',
    flag_country: 'Sri Lanka',
    latitude: 6.45,
    longitude: 80.72,
    speed: 8.4,
    heading: 205,
    status: 'normal',
    expected_interval_sec: 40,
  },
  {
    mmsi: '455004890',
    name: 'MV Atoll Express',
    vessel_type: 'Cargo Feeder',
    flag_country: 'Maldives',
    latitude: 4.35,
    longitude: 73.12,
    speed: 13.2,
    heading: 22,
    status: 'normal',
    expected_interval_sec: 20,
  },
  {
    mmsi: '352008914',
    name: 'MT Coral Meridian',
    vessel_type: 'Oil Tanker',
    flag_country: 'Panama',
    latitude: 14.18,
    longitude: 70.45,
    speed: 14.6,
    heading: 134,
    status: 'normal',
    expected_interval_sec: 25,
  },
  {
    mmsi: '419005672',
    name: 'FV Sindhu Samrat',
    vessel_type: 'Fishing Trawler',
    flag_country: 'India',
    latitude: 10.68,
    longitude: 72.65,
    speed: 6.9,
    heading: 274,
    status: 'signal_gap',
    expected_interval_sec: 40,
    remainingGapSec: 125,
  },
  {
    mmsi: '563007741',
    name: 'MV Strait Horizon',
    vessel_type: 'Container Ship',
    flag_country: 'Singapore',
    latitude: 6.12,
    longitude: 92.4,
    speed: 17.8,
    heading: 288,
    status: 'normal',
    expected_interval_sec: 20,
  },
  {
    mmsi: '431009310',
    name: 'FV Kuroshio Star',
    vessel_type: 'Tuna Longliner',
    flag_country: 'Japan',
    latitude: -4.25,
    longitude: 71.88,
    speed: 9.2,
    heading: 175,
    status: 'dark_vessel',
    expected_interval_sec: 40,
    gapMinutesAgo: 42,
  },
  {
    mmsi: '664001189',
    name: 'MV Victoria Beacon',
    vessel_type: 'Supply Vessel',
    flag_country: 'Seychelles',
    latitude: -4.6,
    longitude: 56.15,
    speed: 10.4,
    heading: 82,
    status: 'normal',
    expected_interval_sec: 30,
  },
  {
    mmsi: '538006422',
    name: 'MT Andaman Voyager',
    vessel_type: 'Chemical Tanker',
    flag_country: 'Marshall Islands',
    latitude: 11.82,
    longitude: 91.55,
    speed: 12.1,
    heading: 342,
    status: 'normal',
    expected_interval_sec: 25,
  },
  {
    mmsi: '419008103',
    name: 'FV Konkan Explorer',
    vessel_type: 'Fishing Vessel',
    flag_country: 'India',
    latitude: 16.45,
    longitude: 72.1,
    speed: 5.4,
    heading: 192,
    status: 'cleared',
    expected_interval_sec: 40,
  },
  {
    mmsi: '257004219',
    name: 'RV Nordic Echo',
    vessel_type: 'Research Vessel',
    flag_country: 'Norway',
    latitude: 9.15,
    longitude: 84.8,
    speed: 10.8,
    heading: 45,
    status: 'normal',
    expected_interval_sec: 30,
  },
  {
    mmsi: '636005518',
    name: 'MV Malabar Trader',
    vessel_type: 'Bulk Carrier',
    flag_country: 'Liberia',
    latitude: 12.95,
    longitude: 81.4,
    speed: 13.5,
    heading: 196,
    status: 'normal',
    expected_interval_sec: 20,
  },
  {
    mmsi: '417009845',
    name: 'FV Jaffna Tide',
    vessel_type: 'Fishing Trawler',
    flag_country: 'Sri Lanka',
    latitude: 9.25,
    longitude: 79.35,
    speed: 4.8,
    heading: 110,
    status: 'mayday',
    expected_interval_sec: 40,
    maydayVerified: 1,
  },
  {
    mmsi: '419007330',
    name: 'MV Coromandel Breeze',
    vessel_type: 'Passenger Ferry',
    flag_country: 'India',
    latitude: 12.48,
    longitude: 92.95,
    speed: 16.0,
    heading: 165,
    status: 'normal',
    expected_interval_sec: 15,
  },
  {
    mmsi: '563009912',
    name: 'FV Southern Drift',
    vessel_type: 'Pelagic Seiner',
    flag_country: 'Singapore',
    latitude: 2.8,
    longitude: 76.25,
    speed: 8.7,
    heading: 240,
    status: 'normal',
    expected_interval_sec: 40,
  },
];

export const SEED_PATROLS = [
  {
    id: 'PAT-01',
    patrol_code: 'ICGS-VIKRAM',
    name: 'ICGS Vikram (Offshore Patrol)',
    unit_type: 'Offshore Patrol Vessel',
    latitude: 9.95,
    longitude: 76.12,
    speed_knots: 22.0,
    availability: 'available',
    home_port: 'Kochi, India',
  },
  {
    id: 'PAT-02',
    patrol_code: 'ICGS-SAMUDRA',
    name: 'ICGS Samudra Prahari',
    unit_type: 'Pollution & Reef Patrol',
    latitude: 11.2,
    longitude: 73.1,
    speed_knots: 20.5,
    availability: 'available',
    home_port: 'Kavaratti, Lakshadweep',
  },
  {
    id: 'PAT-03',
    patrol_code: 'SLNS-SAYURA',
    name: 'SLNS Sayura Maritime Watch',
    unit_type: 'Coastal Guard Cutter',
    latitude: 7.45,
    longitude: 79.6,
    speed_knots: 21.0,
    availability: 'available',
    home_port: 'Colombo, Sri Lanka',
  },
  {
    id: 'PAT-04',
    patrol_code: 'MNDF-HURAVEE',
    name: 'MNDF Huravee Interceptor',
    unit_type: 'Fast Patrol Craft',
    latitude: 3.15,
    longitude: 73.45,
    speed_knots: 26.0,
    availability: 'available',
    home_port: 'Male, Maldives',
  },
  {
    id: 'PAT-05',
    patrol_code: 'ICGS-SANKALP',
    name: 'ICGS Sankalp Andaman Sector',
    unit_type: 'Deep-Sea Surveillance',
    latitude: 11.65,
    longitude: 92.82,
    speed_knots: 23.0,
    availability: 'on_task',
    home_port: 'Port Blair, Andaman',
  },
];

export const SEED_PROTECTED_AREAS = [
  {
    id: 'MPA-01',
    name: 'Gulf of Mannar Marine Biosphere',
    designation: 'UNESCO Marine Biosphere Reserve',
    center_lat: 8.85,
    center_lon: 78.75,
    radius_nm: 45,
    polygon_json: JSON.stringify([
      [9.25, 78.2],
      [9.25, 79.25],
      [8.45, 79.15],
      [8.45, 78.2],
    ]),
    restriction_level: 'No Commercial Trawling',
    description: 'Coral reef, seagrass, and dugong sanctuary between India and Sri Lanka.',
  },
  {
    id: 'MPA-02',
    name: 'Lakshadweep Coral Sanctuary',
    designation: 'Protected Atoll Ecosystem',
    center_lat: 10.65,
    center_lon: 72.55,
    radius_nm: 55,
    polygon_json: JSON.stringify([
      [11.3, 71.9],
      [11.3, 73.2],
      [9.95, 73.2],
      [9.95, 71.9],
    ]),
    restriction_level: 'Restricted Fishing Zone',
    description: 'Sensitive coral atoll habitat monitored under SDG 14.5 conservation targets.',
  },
  {
    id: 'MPA-03',
    name: 'Chagos Pelagic Marine Reserve',
    designation: 'Large-Scale No-Take Reserve',
    center_lat: -5.4,
    center_lon: 71.9,
    radius_nm: 95,
    polygon_json: JSON.stringify([
      [-4.3, 70.8],
      [-4.3, 73.0],
      [-6.5, 73.0],
      [-6.5, 70.8],
    ]),
    restriction_level: 'Zero Extraction Zone',
    description: 'Critical tuna spawning and pelagic biodiversity sanctuary in central Indian Ocean.',
  },
  {
    id: 'MPA-04',
    name: 'Andaman Reef & Turtle Reserve',
    designation: 'Coastal Marine Sanctuary',
    center_lat: 11.45,
    center_lon: 92.35,
    radius_nm: 40,
    polygon_json: JSON.stringify([
      [11.95, 91.95],
      [11.95, 92.75],
      [10.95, 92.75],
      [10.95, 91.95],
    ]),
    restriction_level: 'Protected Reef Corridor',
    description: 'Sea turtle nesting and fringing coral corridor off South Andaman.',
  },
];

function seedDatabaseIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) as count FROM vessels').get() as { count: number };
  if (row.count > 0) return;

  seedFreshData(db);
}

export function resetDatabaseToSeed(db: DatabaseSync): void {
  db.exec(`
    DELETE FROM incidents;
    DELETE FROM ghost_tracks;
    DELETE FROM alerts;
    DELETE FROM ais_messages;
    DELETE FROM vessels;
    DELETE FROM patrol_units;
    DELETE FROM protected_areas;
  `);
  seedFreshData(db);
}

function seedFreshData(db: DatabaseSync): void {
  const now = new Date();
  const nowIso = now.toISOString();

  // Settings
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)'
  );
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    insertSetting.run(key, value, nowIso);
  }

  // Protected areas
  const insertArea = db.prepare(`
    INSERT INTO protected_areas (id, name, designation, center_lat, center_lon, radius_nm, polygon_json, restriction_level, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const area of SEED_PROTECTED_AREAS) {
    insertArea.run(
      area.id,
      area.name,
      area.designation,
      area.center_lat,
      area.center_lon,
      area.radius_nm,
      area.polygon_json,
      area.restriction_level,
      area.description
    );
  }

  // Patrol units
  const insertPatrol = db.prepare(`
    INSERT INTO patrol_units (id, patrol_code, name, unit_type, latitude, longitude, speed_knots, availability, home_port, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of SEED_PATROLS) {
    insertPatrol.run(
      p.id,
      p.patrol_code,
      p.name,
      p.unit_type,
      p.latitude,
      p.longitude,
      p.speed_knots,
      p.availability,
      p.home_port,
      nowIso
    );
  }

  // Vessels & historical AIS breadcrumbs
  const insertVessel = db.prepare(`
    INSERT INTO vessels (
      mmsi, name, vessel_type, flag_country, latitude, longitude, speed, heading,
      last_ais_message, status, expected_interval_sec, gap_started_at, verification_deadline,
      mayday_verified, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMsg = db.prepare(`
    INSERT INTO ais_messages (mmsi, latitude, longitude, speed, heading, message_type, source, received_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const v of SEED_VESSELS) {
    let lastMsgDate = now;
    let gapStartedAt: string | null = null;
    let verificationDeadline: string | null = null;

    if (v.status === 'dark_vessel' && v.gapMinutesAgo) {
      lastMsgDate = new Date(now.getTime() - v.gapMinutesAgo * 60_000);
      gapStartedAt = lastMsgDate.toISOString();
      verificationDeadline = new Date(lastMsgDate.getTime() + 180_000).toISOString();
    } else if (v.status === 'signal_gap' && v.remainingGapSec) {
      const elapsedSec = Math.max(15, 180 - v.remainingGapSec);
      lastMsgDate = new Date(now.getTime() - elapsedSec * 1000);
      gapStartedAt = lastMsgDate.toISOString();
      verificationDeadline = new Date(now.getTime() + v.remainingGapSec * 1000).toISOString();
    }

    insertVessel.run(
      v.mmsi,
      v.name,
      v.vessel_type,
      v.flag_country,
      v.latitude,
      v.longitude,
      v.speed,
      v.heading,
      lastMsgDate.toISOString(),
      v.status,
      v.expected_interval_sec,
      gapStartedAt,
      verificationDeadline,
      v.maydayVerified ?? 0,
      nowIso
    );

    // Insert 4 deterministic breadcrumb AIS messages heading into the current position
    const rad = (v.heading * Math.PI) / 180;
    for (let step = 3; step >= 0; step--) {
      const offsetNm = (v.speed * (step * 10)) / 60;
      const dLat = -(offsetNm / 60) * Math.cos(rad);
      const dLon = -(offsetNm / (60 * Math.max(0.2, Math.cos((v.latitude * Math.PI) / 180)))) * Math.sin(rad);
      const msgTime = new Date(lastMsgDate.getTime() - step * 10 * 60_000).toISOString();
      insertMsg.run(
        v.mmsi,
        Number((v.latitude + dLat).toFixed(4)),
        Number((v.longitude + dLon).toFixed(4)),
        v.speed,
        v.heading,
        v.status === 'mayday' && step === 0 ? 'SafetyMayday' : 'PositionReport',
        'SimulatedAIS',
        msgTime
      );
    }
  }

  // Seed initial Ghost Tracks for the 2 deterministic dark vessels
  const darkVessels = SEED_VESSELS.filter((v) => v.status === 'dark_vessel');
  const insertGhost = db.prepare(`
    INSERT INTO ghost_tracks (
      mmsi, last_lat, last_lon, speed_knots, heading_deg, elapsed_seconds,
      predicted_lat, predicted_lon, uncertainty_radius_nm, path_json, is_estimate, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  for (const dv of darkVessels) {
    const elapsedSec = (dv.gapMinutesAgo ?? 25) * 60;
    const elapsedHours = elapsedSec / 3600;
    const distanceNm = dv.speed * elapsedHours;
    const rad = (dv.heading * Math.PI) / 180;
    const waypoints: Array<{ lat: number; lon: number; label: string; minutesOffset: number }> = [
      { lat: dv.latitude, lon: dv.longitude, label: 'Last Confirmed AIS', minutesOffset: 0 },
    ];
    for (const frac of [0.25, 0.5, 0.75, 1.0]) {
      const stepNm = distanceNm * frac;
      const pLat = dv.latitude + (stepNm / 60) * Math.cos(rad);
      const pLon =
        dv.longitude +
        (stepNm / (60 * Math.max(0.2, Math.cos((dv.latitude * Math.PI) / 180)))) * Math.sin(rad);
      waypoints.push({
        lat: Number(pLat.toFixed(4)),
        lon: Number(pLon.toFixed(4)),
        label: frac === 1 ? 'Estimated Current Position' : `Estimated +${Math.round((elapsedSec * frac) / 60)}m`,
        minutesOffset: Math.round((elapsedSec * frac) / 60),
      });
    }
    const finalPt = waypoints[waypoints.length - 1];
    const uncertaintyNm = Number(Math.max(2.0, elapsedHours * (dv.speed * 0.25) + 1.4).toFixed(2));
    insertGhost.run(
      dv.mmsi,
      dv.latitude,
      dv.longitude,
      dv.speed,
      dv.heading,
      elapsedSec,
      finalPt.lat,
      finalPt.lon,
      uncertaintyNm,
      JSON.stringify(waypoints),
      nowIso
    );
  }

  // Seed initial alerts & incidents
  const insertAlert = db.prepare(`
    INSERT INTO alerts (
      alert_code, mmsi, vessel_name, alert_type, severity, latitude, longitude,
      detected_at, status, recommended_action, notes, reviewed_at, resolved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertAlert.run(
    'ALT-1001',
    '419002458',
    'FV Matsya Varsha',
    'DARK_VESSEL',
    'high',
    8.65,
    77.95,
    new Date(now.getTime() - 25 * 60_000).toISOString(),
    'open',
    'Suspected dark vessel near Gulf of Mannar Biosphere. Human verification required; review estimated dead-reckoning track and nearest patrol ICGS Vikram.',
    'Verification timer (180s) expired with no AIS resumption.',
    null,
    null
  );

  insertAlert.run(
    'ALT-1002',
    '431009310',
    'FV Kuroshio Star',
    'DARK_VESSEL',
    'high',
    -4.25,
    71.88,
    new Date(now.getTime() - 39 * 60_000).toISOString(),
    'open',
    'Suspected dark vessel adjacent to Chagos Pelagic Reserve. Human verification required; verify satellite/coastal reception before recommending patrol.',
    'Signal absent for 42 minutes.',
    null,
    null
  );

  insertAlert.run(
    'ALT-1003',
    '419005672',
    'FV Sindhu Samrat',
    'AIS_GAP',
    'medium',
    10.68,
    72.65,
    new Date(now.getTime() - 55_000).toISOString(),
    'open',
    '180-second verification timer active inside Lakshadweep Sanctuary zone. Monitor for signal return.',
    'Awaiting verification countdown.',
    null,
    null
  );

  insertAlert.run(
    'ALT-1004',
    '417009845',
    'FV Jaffna Tide',
    'MAYDAY_VERIFIED',
    'critical',
    9.25,
    79.35,
    new Date(now.getTime() - 8 * 60_000).toISOString(),
    'reviewed',
    'Verified simulated Mayday distress alert. Prioritize rescue coordination check with SLNS Sayura Maritime Watch.',
    'Simulated distress channel verification logged.',
    new Date(now.getTime() - 5 * 60_000).toISOString(),
    null
  );

  insertAlert.run(
    'ALT-1005',
    '419008103',
    'FV Konkan Explorer',
    'SIGNAL_RECOVERED',
    'low',
    16.45,
    72.1,
    new Date(now.getTime() - 65 * 60_000).toISOString(),
    'resolved',
    'AIS transmission resumed after temporary reception gap. Case marked cleared.',
    'Operator confirmed VHF transponder reset.',
    new Date(now.getTime() - 60 * 60_000).toISOString(),
    new Date(now.getTime() - 55 * 60_000).toISOString()
  );

  // Seed initial incidents
  const insertIncident = db.prepare(`
    INSERT INTO incidents (
      incident_code, mmsi, vessel_name, alert_id, incident_type, status, gap_duration_sec,
      last_lat, last_lon, predicted_lat, predicted_lon, uncertainty_nm,
      recommended_patrol_id, patrol_distance_nm, summary, created_at, closed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertIncident.run(
    'INC-2026-001',
    '419002458',
    'FV Matsya Varsha',
    1,
    'Suspected Dark Vessel',
    'open',
    1680,
    8.65,
    77.95,
    8.62,
    78.0,
    2.31,
    'PAT-03',
    122.4,
    'AIS transmission stopped south-east of Kanyakumari near Gulf of Mannar buffer. Dead-reckoning track generated for human verification.',
    new Date(now.getTime() - 25 * 60_000).toISOString(),
    null
  );

  insertIncident.run(
    'INC-2026-002',
    '431009310',
    'FV Kuroshio Star',
    2,
    'Suspected Dark Vessel',
    'open',
    2520,
    -4.25,
    71.88,
    -4.36,
    71.89,
    3.01,
    'PAT-04',
    453.2,
    'Tuna longliner ceased AIS broadcasts near northern boundary of Chagos Pelagic Reserve. Estimated position computed.',
    new Date(now.getTime() - 39 * 60_000).toISOString(),
    null
  );

  insertIncident.run(
    'INC-2026-003',
    '417009845',
    'FV Jaffna Tide',
    4,
    'Verified Mayday Distress',
    'reviewed',
    0,
    9.25,
    79.35,
    9.25,
    79.35,
    0.5,
    'PAT-03',
    109.1,
    'Simulated verified Mayday safety broadcast received near Palk Bay sector. Nearest rescue-capable patrol unit identified.',
    new Date(now.getTime() - 8 * 60_000).toISOString(),
    null
  );

  insertIncident.run(
    'INC-2026-004',
    '419008103',
    'FV Konkan Explorer',
    5,
    'AIS Signal Recovery (Cleared)',
    'resolved',
    290,
    16.45,
    72.1,
    null,
    null,
    null,
    'PAT-02',
    319.8,
    'Temporary 290-second AIS dropout resolved automatically upon signal restoration. No enforcement action required.',
    new Date(now.getTime() - 70 * 60_000).toISOString(),
    new Date(now.getTime() - 55 * 60_000).toISOString()
  );
}
