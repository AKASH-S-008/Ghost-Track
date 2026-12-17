import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Anchor, Compass, Download, Layers, RotateCcw, Shield } from 'lucide-react';
import { api } from '../api';
import type {
  GhostTrackItem,
  PatrolUnit,
  ProtectedArea,
  SystemSettings,
  Vessel,
} from '../types';
import { VESSEL_STATUS_META, formatCoord, formatUtcTime } from '../types';
import { StatusText } from './StatusText';

interface LiveMapViewProps {
  vessels: Vessel[];
  focusedMmsi: string | null;
  onClearFocus: () => void;
  settings: SystemSettings | null;
  onRefresh: () => Promise<void>;
}

export function LiveMapView({
  vessels,
  focusedMmsi,
  onClearFocus,
  settings,
  onRefresh,
}: LiveMapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<{
    areas: L.LayerGroup;
    tracks: L.LayerGroup;
    vessels: L.LayerGroup;
    patrols: L.LayerGroup;
    intercept: L.LayerGroup;
  } | null>(null);

  const [ghostTracks, setGhostTracks] = useState<GhostTrackItem[]>([]);
  const [protectedAreas, setProtectedAreas] = useState<ProtectedArea[]>([]);
  const [patrols, setPatrols] = useState<PatrolUnit[]>([]);
  const [selectedVesselMmsi, setSelectedVesselMmsi] = useState<string | null>(focusedMmsi);
  const [darkMapStyle, setDarkMapStyle] = useState<boolean>(true);
  const [showMpas, setShowMpas] = useState<boolean>(true);
  const [showPatrols, setShowPatrols] = useState<boolean>(true);
  const [reportMsg, setReportMsg] = useState<string | null>(null);

  useEffect(() => {
    if (focusedMmsi) {
      setSelectedVesselMmsi(focusedMmsi);
    }
  }, [focusedMmsi]);

  // Fetch ghost tracks, protected areas, and patrol units
  const loadMapOverlays = async (targetMmsi?: string | null) => {
    try {
      const [gtRes, mpaRes, patRes] = await Promise.all([
        api.getGhostTracks(),
        api.getProtectedAreas(),
        api.getPatrols(targetMmsi ? { mmsi: targetMmsi } : undefined),
      ]);
      setGhostTracks(gtRes.ghost_tracks);
      setProtectedAreas(mpaRes.protected_areas);
      setPatrols(patRes.patrols);
    } catch (err) {
      console.error('Failed to load map overlays:', err);
    }
  };

  useEffect(() => {
    loadMapOverlays(selectedVesselMmsi);
  }, [vessels, selectedVesselMmsi]);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const defaultLat = Number(settings?.map_default_lat ?? 9.5) || 9.5;
    const defaultLon = Number(settings?.map_default_lon ?? 77.5) || 77.5;
    const defaultZoom = Number(settings?.map_default_zoom ?? 5) || 5;

    const map = L.map(mapContainerRef.current, {
      center: [defaultLat, defaultLon],
      zoom: defaultZoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const areas = L.layerGroup().addTo(map);
    const tracks = L.layerGroup().addTo(map);
    const vesselsGroup = L.layerGroup().addTo(map);
    const patrolsGroup = L.layerGroup().addTo(map);
    const intercept = L.layerGroup().addTo(map);

    mapRef.current = map;
    layersRef.current = {
      areas,
      tracks,
      vessels: vesselsGroup,
      patrols: patrolsGroup,
      intercept,
    };

    return () => {
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
    };
  }, []);

  // Sync map layers whenever data changes
  useEffect(() => {
    const map = mapRef.current;
    const groups = layersRef.current;
    if (!map || !groups) return;

    groups.areas.clearLayers();
    groups.tracks.clearLayers();
    groups.vessels.clearLayers();
    groups.patrols.clearLayers();
    groups.intercept.clearLayers();

    // 1. Marine Protected Areas
    if (showMpas) {
      for (const area of protectedAreas) {
        const poly = L.polygon(area.polygon, {
          color: '#22D3EE',
          weight: 1.5,
          dashArray: '5, 5',
          fillColor: '#0EA5E9',
          fillOpacity: 0.08,
        });
        poly.bindPopup(
          `<div class="text-xs space-y-1">
            <div class="font-semibold text-cyan-300">${area.name}</div>
            <div class="text-slate-300">${area.designation}</div>
            <div class="text-amber-300">${area.restriction_level}</div>
          </div>`
        );
        poly.addTo(groups.areas);
      }
    }

    // 2. Estimated Ghost Tracks & Uncertainty Circles
    for (const gt of ghostTracks) {
      const latLngs: [number, number][] = gt.waypoints.map((w) => [w.lat, w.lon]);
      if (latLngs.length >= 2) {
        L.polyline(latLngs, {
          color: '#EF4444',
          weight: 2.5,
          dashArray: '6, 6',
          opacity: 0.9,
        }).addTo(groups.tracks);
      }

      // Uncertainty circle around estimated position (1 nm = 1852 meters)
      L.circle([gt.predicted_lat, gt.predicted_lon], {
        radius: gt.uncertainty_radius_nm * 1852,
        color: '#EF4444',
        weight: 1.5,
        dashArray: '3, 5',
        fillColor: '#EF4444',
        fillOpacity: 0.14,
      })
        .bindPopup(
          `<div class="text-xs space-y-1">
            <div class="font-semibold text-red-400">Estimated Position (Unverified)</div>
            <div>${gt.vessel_name ?? gt.mmsi} · MMSI ${gt.mmsi}</div>
            <div>Est: ${formatCoord(gt.predicted_lat, gt.predicted_lon)}</div>
            <div>Uncertainty Radius: ${gt.uncertainty_radius_nm} nm</div>
            <div class="text-slate-400">Dead-reckoning estimate only.</div>
          </div>`
        )
        .addTo(groups.tracks);

      // Predicted position marker
      L.circleMarker([gt.predicted_lat, gt.predicted_lon], {
        radius: 5,
        color: '#FCA5A5',
        weight: 2,
        fillColor: '#EF4444',
        fillOpacity: 0.9,
      }).addTo(groups.tracks);
    }

    // 3. Monitored Vessels
    for (const v of vessels) {
      const meta = VESSEL_STATUS_META[v.status] ?? VESSEL_STATUS_META.normal;
      const isSelected = v.mmsi === selectedVesselMmsi;

      const marker = L.circleMarker([v.latitude, v.longitude], {
        radius: isSelected ? 9 : 6.5,
        color: isSelected ? '#FFFFFF' : '#070D17',
        weight: isSelected ? 2.5 : 1.5,
        fillColor: meta.colorHex,
        fillOpacity: 0.95,
      });

      marker.bindPopup(
        `<div class="text-xs space-y-1 min-w-[180px]">
          <div class="font-semibold text-white">${v.name}</div>
          <div class="text-slate-300">MMSI: <span class="font-mono">${v.mmsi}</span></div>
          <div>Status: <strong style="color:${meta.colorHex}">${meta.label}</strong></div>
          <div>Speed: ${v.speed.toFixed(1)} kn · Heading: ${v.heading}°</div>
          <div>Position: ${formatCoord(v.latitude, v.longitude)}</div>
        </div>`
      );

      marker.on('click', () => {
        setSelectedVesselMmsi(v.mmsi);
      });

      marker.addTo(groups.vessels);
    }

    // 4. Registered Patrol Units
    if (showPatrols) {
      for (const p of patrols) {
        const patrolIcon = L.divIcon({
          className: '',
          html: `<div style="width:22px;height:22px;border-radius:4px;background:#0E192B;border:2px solid ${
            p.is_recommended ? '#22D3EE' : '#38BDF8'
          };display:flex;align-items:center;justify-content:center;color:#22D3EE;font-size:10px;font-weight:700;box-shadow:0 2px 8px rgba(0,0,0,0.6);">P</div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });

        L.marker([p.latitude, p.longitude], { icon: patrolIcon })
          .bindPopup(
            `<div class="text-xs space-y-1">
              <div class="font-semibold text-cyan-300">${p.name}</div>
              <div>Unit ID: ${p.patrol_code} · ${p.home_port}</div>
              <div>Speed: ${p.speed_knots} kn · Status: ${p.availability}</div>
              ${
                p.distance_nm !== null
                  ? `<div class="text-emerald-300">Distance to selected target: ${p.distance_nm} nm</div>`
                  : ''
              }
            </div>`
          )
          .addTo(groups.patrols);
      }
    }

    // 5. Highlight recommended patrol intercept vector if a vessel is selected
    if (selectedVesselMmsi) {
      const selected = vessels.find((v) => v.mmsi === selectedVesselMmsi);
      const gt = ghostTracks.find((g) => g.mmsi === selectedVesselMmsi);
      const recPatrol = patrols.find((p) => p.is_recommended);
      if (selected && recPatrol && (selected.status === 'dark_vessel' || selected.status === 'mayday' || selected.status === 'signal_gap')) {
        const targetLat = gt?.predicted_lat ?? selected.latitude;
        const targetLon = gt?.predicted_lon ?? selected.longitude;
        L.polyline(
          [
            [recPatrol.latitude, recPatrol.longitude],
            [targetLat, targetLon],
          ],
          {
            color: '#22D3EE',
            weight: 1.75,
            dashArray: '4, 6',
            opacity: 0.75,
          }
        ).addTo(groups.intercept);
      }
    }
  }, [vessels, ghostTracks, protectedAreas, patrols, selectedVesselMmsi, showMpas, showPatrols]);

  // Pan map when user explicitly focuses a vessel from Dashboard/Alerts/Registry
  useEffect(() => {
    if (!focusedMmsi || !mapRef.current) return;
    const target = vessels.find((v) => v.mmsi === focusedMmsi);
    if (target) {
      mapRef.current.setView([target.latitude, target.longitude], 7, { animate: true });
    }
  }, [focusedMmsi, vessels]);

  const selectedVessel = vessels.find((v) => v.mmsi === selectedVesselMmsi) ?? null;
  const selectedTrack = ghostTracks.find((g) => g.mmsi === selectedVesselMmsi) ?? null;
  const recommendedPatrol = patrols.find((p) => p.is_recommended) ?? patrols[0] ?? null;

  const handleResetView = () => {
    if (!mapRef.current) return;
    const lat = Number(settings?.map_default_lat ?? 9.5) || 9.5;
    const lon = Number(settings?.map_default_lon ?? 77.5) || 77.5;
    const zoom = Number(settings?.map_default_zoom ?? 5) || 5;
    mapRef.current.setView([lat, lon], zoom);
    onClearFocus();
  };

  const handleDownloadPdf = async (mmsi: string) => {
    setReportMsg(null);
    try {
      const res = await api.generateReport({ mmsi });
      window.open(res.pdf_url, '_blank');
      setReportMsg(`PDF report ready for ${res.incident.incident_code}.`);
    } catch (err) {
      setReportMsg(err instanceof Error ? err.message : 'Report generation failed');
    }
  };

  return (
    <div className="space-y-4">
      {/* Map Toolbar & Legend */}
      <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-emerald-400">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Normal
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-400">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Signal Gap
          </span>
          <span className="inline-flex items-center gap-1.5 text-red-400">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Suspected Dark
          </span>
          <span className="inline-flex items-center gap-1.5 text-blue-400">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> Mayday
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Cleared
          </span>
          <span className="inline-flex items-center gap-1.5 text-cyan-400">
            <span className="h-3 w-3 rounded-xs border border-cyan-400 text-[8px] flex items-center justify-center font-bold">
              P
            </span>{' '}
            Patrol Unit
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMpas((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              showMpas
                ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                : 'border-slate-700 bg-slate-800/50 text-slate-400'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            <span>Protected Areas</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPatrols((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              showPatrols
                ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                : 'border-slate-700 bg-slate-800/50 text-slate-400'
            }`}
          >
            <Anchor className="h-3.5 w-3.5" />
            <span>Patrol Units</span>
          </button>

          <button
            type="button"
            onClick={() => setDarkMapStyle((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/60 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 cursor-pointer"
          >
            <Layers className="h-3.5 w-3.5 text-cyan-400" />
            <span>{darkMapStyle ? 'Dark Chart' : 'OSM Standard'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetView}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/60 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset View</span>
          </button>
        </div>
      </div>

      {/* Map + Inspector Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8">
          <div
            ref={mapContainerRef}
            className={`h-[560px] w-full rounded-lg border border-slate-800/80 overflow-hidden ${
              darkMapStyle ? 'ghosttrack-dark-tiles' : ''
            }`}
          />
        </div>

        {/* Vessel & Ghost Track Inspector */}
        <aside className="xl:col-span-4 rounded-lg border border-slate-800/80 bg-[#0D1829] p-5 flex flex-col justify-between space-y-4">
          {selectedVessel ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-white">
                    {selectedVessel.name}
                  </h2>
                  <div className="font-mono-tabular text-xs text-slate-400">
                    MMSI {selectedVessel.mmsi} · {selectedVessel.flag_country}
                  </div>
                </div>
                <StatusText status={selectedVessel.status} />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-400">Vessel Type</div>
                  <div className="mt-0.5 font-medium text-slate-100">
                    {selectedVessel.vessel_type}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Speed / Heading</div>
                  <div className="mt-0.5 font-mono-tabular text-slate-100">
                    {selectedVessel.speed.toFixed(1)} kn · {selectedVessel.heading}°
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-slate-400">Last Confirmed Position</div>
                  <div className="mt-0.5 font-mono-tabular text-slate-100">
                    {formatCoord(selectedVessel.latitude, selectedVessel.longitude)}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-slate-400">Last AIS Transmission</div>
                  <div className="mt-0.5 font-mono-tabular text-slate-200">
                    {formatUtcTime(selectedVessel.last_ais_message)}
                  </div>
                </div>
              </div>

              {selectedTrack && (
                <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3.5 space-y-2 text-xs">
                  <div className="font-semibold text-red-300">
                    Estimated Ghost Track (Unverified)
                  </div>
                  <div className="font-mono-tabular text-slate-200">
                    Predicted: {formatCoord(selectedTrack.predicted_lat, selectedTrack.predicted_lon)}
                  </div>
                  <div className="font-mono-tabular text-slate-300">
                    Uncertainty Radius: {selectedTrack.uncertainty_radius_nm} nm · Elapsed:{' '}
                    {Math.round(selectedTrack.elapsed_seconds / 60)} min
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Dead-reckoning estimate only. Missing AIS signals require human verification.
                  </p>
                </div>
              )}

              {recommendedPatrol && (
                <div className="rounded-md border border-slate-800 bg-[#08101E] p-3.5 space-y-1.5 text-xs">
                  <div className="font-medium text-cyan-300">Nearest Patrol Recommendation</div>
                  <div className="text-white font-medium">{recommendedPatrol.name}</div>
                  <div className="font-mono-tabular text-slate-300">
                    Distance: {recommendedPatrol.distance_nm ?? '--'} nm · ETA:{' '}
                    {recommendedPatrol.eta_hours ?? '--'} hrs
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Recommendation only — requires human authorization.
                  </div>
                </div>
              )}

              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(selectedVessel.mmsi)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Incident PDF</span>
                </button>

                {selectedVessel.status === 'normal' ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.triggerGap({ mmsi: selectedVessel.mmsi, fastExpire: true });
                      await onRefresh();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                  >
                    <span>Simulate Dark Gap</span>
                  </button>
                ) : (
                  (selectedVessel.status === 'dark_vessel' ||
                    selectedVessel.status === 'signal_gap' ||
                    selectedVessel.status === 'mayday') && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.restoreSignal({ mmsi: selectedVessel.mmsi });
                        await onRefresh();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                    >
                      <span>Restore AIS Signal</span>
                    </button>
                  )
                )}
              </div>
              {reportMsg && <div className="text-xs text-cyan-300">{reportMsg}</div>}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 space-y-3">
              <Compass className="h-10 w-10 text-cyan-400/80" />
              <h2 className="font-display text-base font-semibold text-white">
                Select a Vessel Marker
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed max-w-xs">
                Click any vessel on the Indian Ocean map to inspect live AIS telemetry, estimated
                ghost-track uncertainty circles, and nearest patrol unit distances.
              </p>
              <div className="w-full pt-4 border-t border-slate-800 space-y-2 text-left">
                <div className="text-xs font-medium text-slate-300">Priority Vessels</div>
                {vessels
                  .filter((v) => v.status !== 'normal')
                  .slice(0, 4)
                  .map((v) => (
                    <button
                      key={v.mmsi}
                      type="button"
                      onClick={() => {
                        setSelectedVesselMmsi(v.mmsi);
                        mapRef.current?.setView([v.latitude, v.longitude], 7, { animate: true });
                      }}
                      className="w-full flex items-center justify-between rounded-md border border-slate-800 bg-[#08101E] px-3 py-2 text-xs hover:border-cyan-500/50 transition-colors cursor-pointer"
                    >
                      <span className="font-medium text-white truncate">{v.name}</span>
                      <StatusText status={v.status} />
                    </button>
                  ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
