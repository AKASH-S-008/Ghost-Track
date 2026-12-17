import { useEffect, useState } from 'react';
import { Anchor, Check, CheckCheck, Download, MapPin } from 'lucide-react';
import { api } from '../api';
import type { AlertItem, PatrolUnit } from '../types';
import { formatCoord, formatUtcTime } from '../types';
import { SeverityText } from './StatusText';

interface AlertsViewProps {
  onFocusVesselOnMap: (mmsi: string) => void;
  onRefreshDashboard: () => Promise<void>;
}

export function AlertsView({ onFocusVesselOnMap, onRefreshDashboard }: AlertsViewProps) {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [selectedAlert, setSelectedAlert] = useState<AlertItem | null>(null);
  const [patrols, setPatrols] = useState<PatrolUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadAlerts = async () => {
    try {
      const res = await api.getAlerts({ status: statusFilter, severity: severityFilter });
      setAlerts(res.alerts);
      if (res.alerts.length > 0 && !selectedAlert) {
        setSelectedAlert(res.alerts[0]);
      }
    } catch (err) {
      console.error('Failed to load alerts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [statusFilter, severityFilter]);

  useEffect(() => {
    const target = selectedAlert;
    api
      .getPatrols(target ? { mmsi: target.mmsi } : undefined)
      .then((res) => setPatrols(res.patrols))
      .catch((err) => console.error('Failed to load patrols:', err));
  }, [selectedAlert]);

  const handleReview = async (id: number) => {
    setBusyId(id);
    try {
      await api.reviewAlert(id);
      await loadAlerts();
      await onRefreshDashboard();
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (id: number) => {
    setBusyId(id);
    try {
      await api.resolveAlert(id);
      await loadAlerts();
      await onRefreshDashboard();
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadReport = async (mmsi: string) => {
    const res = await api.generateReport({ mmsi });
    window.open(res.pdf_url, '_blank');
  };

  return (
    <div className="space-y-6">
      {/* Human Verification Banner */}
      <div className="rounded-lg border border-amber-500/30 bg-[#141C2B] px-4 py-3 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong>Verification Notice:</strong> Missing AIS transmissions do not automatically
          indicate illegal activity. All alerts are labeled as suspected incidents requiring human
          verification.
        </span>
        <span className="text-slate-400">Demonstration Notification Adapter Active</span>
      </div>

      {/* Filters */}
      <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-md bg-[#08101E] border border-slate-800 p-1">
          {[
            { id: 'all', label: 'All Alerts' },
            { id: 'open', label: 'Open' },
            { id: 'reviewed', label: 'Reviewed' },
            { id: 'resolved', label: 'Resolved' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by severity"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded-md border border-slate-700 bg-[#08101E] px-3 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
        >
          <option value="all">Severity: All</option>
          <option value="critical">Critical (Mayday)</option>
          <option value="high">High (Dark / Protected Area)</option>
          <option value="medium">Medium (AIS Gap)</option>
          <option value="low">Low (Recovered)</option>
        </select>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Alert Queue */}
        <section className="xl:col-span-7 space-y-3">
          {loading ? (
            <div className="rounded-lg border border-slate-800 bg-[#0D1829] p-8 text-center text-xs text-slate-400">
              Loading alerts...
            </div>
          ) : alerts.length === 0 ? (
            <div className="rounded-lg border border-slate-800 bg-[#0D1829] p-8 text-center text-xs text-slate-400">
              No alerts match the selected filters.
            </div>
          ) : (
            alerts.map((alert) => {
              const isSelected = selectedAlert?.id === alert.id;
              return (
                <div
                  key={alert.id}
                  onClick={() => setSelectedAlert(alert)}
                  className={`rounded-lg border p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-cyan-500/60 bg-[#101F36]'
                      : 'border-slate-800/80 bg-[#0D1829] hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <span className="font-mono-tabular font-semibold text-cyan-300">
                          {alert.alert_code}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="font-medium text-white">{alert.vessel_name}</span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="font-mono-tabular text-slate-400">MMSI {alert.mmsi}</span>
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        {alert.alert_type} · {formatCoord(alert.latitude, alert.longitude)} ·{' '}
                        <span className="font-mono-tabular">{formatUtcTime(alert.detected_at)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <SeverityText severity={alert.severity} />
                      <span className="capitalize text-slate-300">{alert.status}</span>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-300">
                    {alert.recommended_action}
                  </p>

                  <div
                    className="mt-4 pt-3 border-t border-slate-800/70 flex flex-wrap items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      disabled={busyId === alert.id || alert.status !== 'open'}
                      onClick={() => handleReview(alert.id)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#08101E] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 disabled:opacity-45 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5 text-cyan-400" />
                      <span>Mark Reviewed</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyId === alert.id || alert.status === 'resolved'}
                      onClick={() => handleResolve(alert.id)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-45 cursor-pointer"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>Mark Resolved</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onFocusVesselOnMap(alert.mmsi)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#08101E] px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:border-cyan-500/50 cursor-pointer"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>View on Map</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownloadReport(alert.mmsi)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500/15 border border-cyan-500/35 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download Report</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>

        {/* Patrol Management & Distance Recommendation */}
        <aside className="xl:col-span-5 rounded-lg border border-slate-800/80 bg-[#0D1829] p-5 h-fit space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Patrol Unit Recommendations
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {selectedAlert
                  ? `Distances calculated to ${selectedAlert.vessel_name} (${selectedAlert.mmsi})`
                  : 'Select an alert to calculate patrol distances'}
              </p>
            </div>
            <Anchor className="h-4 w-4 text-cyan-400 shrink-0" />
          </div>

          <div className="space-y-2.5">
            {patrols.map((p) => (
              <div
                key={p.id}
                className={`rounded-md border p-3 text-xs ${
                  p.is_recommended
                    ? 'border-cyan-500/50 bg-cyan-500/10'
                    : 'border-slate-800 bg-[#08101E]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium text-white">{p.name}</div>
                  {p.is_recommended && (
                    <span className="text-[11px] font-semibold text-cyan-300">
                      Recommended Nearest
                    </span>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-slate-400">
                  <span>
                    {p.patrol_code} · {p.home_port}
                  </span>
                  <span
                    className={
                      p.availability === 'available' ? 'text-emerald-400' : 'text-amber-400'
                    }
                  >
                    {p.availability === 'available' ? 'Available' : 'On Task'}
                  </span>
                </div>

                <div className="mt-2 pt-2 border-t border-slate-800/70 flex items-center justify-between font-mono-tabular text-slate-300">
                  <span>{formatCoord(p.latitude, p.longitude)}</span>
                  <span className="text-cyan-300">
                    {p.distance_nm !== null ? `${p.distance_nm} nm` : '--'}
                    {p.eta_hours !== null ? ` (${p.eta_hours}h)` : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500">
            Recommendation only: GhostTrack calculates great-circle proximity to assist operators
            and never dispatches patrol vessels automatically.
          </p>
        </aside>
      </div>
    </div>
  );
}
