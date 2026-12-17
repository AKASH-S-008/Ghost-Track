import { useEffect, useState } from 'react';
import { Download, FilePlus2, FileText } from 'lucide-react';
import { api } from '../api';
import type { IncidentItem, Vessel } from '../types';
import { formatCoord, formatUtcTime } from '../types';

interface ReportsViewProps {
  vessels: Vessel[];
}

export function ReportsView({ vessels }: ReportsViewProps) {
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [selectedIncident, setSelectedIncident] = useState<IncidentItem | null>(null);
  const [targetMmsi, setTargetMmsi] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadIncidents = async (focusId?: number) => {
    try {
      const res = await api.getIncidents();
      setIncidents(res.incidents);
      if (focusId) {
        const match = res.incidents.find((i) => i.id === focusId);
        if (match) setSelectedIncident(match);
      } else if (res.incidents.length > 0 && !selectedIncident) {
        setSelectedIncident(res.incidents[0]);
      }
    } catch (err) {
      console.error('Failed to load incidents:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIncidents();
  }, []);

  const handleGenerateNew = async () => {
    const mmsi = targetMmsi || vessels.find((v) => v.status !== 'normal')?.mmsi || vessels[0]?.mmsi;
    if (!mmsi) return;
    setBusy(true);
    try {
      const res = await api.generateReport({ mmsi });
      await loadIncidents(res.incident.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Generate Report Bar */}
      <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Incident Intelligence Reports
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Generate and download structured PDF incident briefs containing last confirmed AIS
            telemetry, dead-reckoning estimates, and patrol recommendations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select vessel for report"
            value={targetMmsi}
            onChange={(e) => setTargetMmsi(e.target.value)}
            className="rounded-md border border-slate-700 bg-[#08101E] px-3 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            <option value="">Select vessel...</option>
            {vessels.map((v) => (
              <option key={v.mmsi} value={v.mmsi}>
                {v.name} ({v.mmsi}) — {v.status}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={busy || vessels.length === 0}
            onClick={handleGenerateNew}
            className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>Generate Incident Report</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Incident List */}
        <section className="xl:col-span-5 rounded-lg border border-slate-800/80 bg-[#0D1829] p-4 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-300 px-1 mb-2">
            Recorded Incidents ({incidents.length})
          </h3>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading incidents...</div>
          ) : incidents.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">No incidents logged yet.</div>
          ) : (
            incidents.map((inc) => {
              const active = selectedIncident?.id === inc.id;
              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedIncident(inc)}
                  className={`w-full text-left rounded-md border p-3.5 transition-colors cursor-pointer ${
                    active
                      ? 'border-cyan-500/50 bg-[#102038]'
                      : 'border-slate-800 bg-[#08101E] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono-tabular font-semibold text-cyan-300">
                      {inc.incident_code}
                    </span>
                    <span className="capitalize text-slate-400">{inc.status}</span>
                  </div>
                  <div className="mt-1 text-sm font-medium text-white">{inc.vessel_name}</div>
                  <div className="mt-0.5 text-xs text-slate-400">
                    {inc.incident_type} · MMSI <span className="font-mono-tabular">{inc.mmsi}</span>
                  </div>
                </button>
              );
            })
          )}
        </section>

        {/* Report Preview & PDF Download */}
        <section className="xl:col-span-7 rounded-lg border border-slate-800/80 bg-[#0D1829] p-6">
          {selectedIncident ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <div className="text-xs font-medium text-cyan-400">
                    GhostTrack Incident Brief · Team VISION AQUA
                  </div>
                  <h3 className="mt-1 font-display text-xl font-semibold text-white">
                    {selectedIncident.incident_code} — {selectedIncident.vessel_name}
                  </h3>
                  <div className="mt-1 font-mono-tabular text-xs text-slate-400">
                    MMSI {selectedIncident.mmsi} · {selectedIncident.vessel_type ?? 'Vessel'} · Flag:{' '}
                    {selectedIncident.flag_country ?? 'Unknown'}
                  </div>
                </div>

                <a
                  href={`/api/reports/${selectedIncident.id}/pdf`}
                  download
                  className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  <span>Download PDF</span>
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="rounded-md border border-slate-800 bg-[#08101E] p-3.5 space-y-1.5">
                  <div className="text-slate-400">Last Confirmed Telemetry</div>
                  <div className="font-mono-tabular text-slate-100">
                    Coords: {formatCoord(selectedIncident.last_lat, selectedIncident.last_lon)}
                  </div>
                  <div className="font-mono-tabular text-slate-300">
                    Speed / Hdg: {selectedIncident.speed ?? '--'} kn /{' '}
                    {selectedIncident.heading ?? '--'}°
                  </div>
                  <div className="font-mono-tabular text-slate-400">
                    Last AIS: {formatUtcTime(selectedIncident.last_ais_message)}
                  </div>
                  <div className="font-mono-tabular text-amber-300">
                    Gap Duration: {selectedIncident.gap_duration_sec}s (
                    {Math.round(selectedIncident.gap_duration_sec / 60)} min)
                  </div>
                </div>

                <div className="rounded-md border border-slate-800 bg-[#08101E] p-3.5 space-y-1.5">
                  <div className="text-slate-400">Dead-Reckoning Estimate & Patrol</div>
                  <div className="font-mono-tabular text-slate-100">
                    Predicted:{' '}
                    {selectedIncident.predicted_lat !== null &&
                    selectedIncident.predicted_lon !== null
                      ? formatCoord(selectedIncident.predicted_lat, selectedIncident.predicted_lon)
                      : 'N/A (Cleared / Active)'}
                  </div>
                  <div className="font-mono-tabular text-slate-300">
                    Uncertainty:{' '}
                    {selectedIncident.uncertainty_nm !== null
                      ? `${selectedIncident.uncertainty_nm} nm`
                      : '--'}
                  </div>
                  <div className="text-cyan-300">
                    Patrol Rec: {selectedIncident.patrol_name ?? 'Pending assignment'}
                  </div>
                  <div className="font-mono-tabular text-slate-300">
                    Patrol Distance:{' '}
                    {selectedIncident.patrol_distance_nm !== null
                      ? `${selectedIncident.patrol_distance_nm} nm`
                      : '--'}
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="font-semibold text-slate-300">Incident Summary & Review Status</div>
                <p className="leading-relaxed text-slate-300">{selectedIncident.summary}</p>
                <div className="pt-2 flex flex-wrap items-center gap-4 text-slate-400">
                  <span>
                    Review Status:{' '}
                    <strong className="capitalize text-white">{selectedIncident.status}</strong>
                  </span>
                  <span>
                    Created:{' '}
                    <strong className="font-mono-tabular text-slate-200">
                      {formatUtcTime(selectedIncident.created_at)}
                    </strong>
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
              <FileText className="h-8 w-8 text-slate-500" />
              <span>Select an incident from the list to preview and download its PDF report.</span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
