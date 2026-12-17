import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Siren,
  WifiOff,
} from 'lucide-react';
import { api } from '../api';
import type { DashboardData, PageView, Vessel } from '../types';
import { formatCoord, formatUtcTime } from '../types';
import { SeverityText } from './StatusText';

interface DashboardViewProps {
  data: DashboardData | null;
  vessels: Vessel[];
  onRefresh: () => Promise<void>;
  onNavigate: (page: PageView) => void;
  onFocusVesselOnMap: (mmsi: string) => void;
}

export function DashboardView({
  data,
  vessels,
  onRefresh,
  onNavigate,
  onFocusVesselOnMap,
}: DashboardViewProps) {
  const [selectedMmsi, setSelectedMmsi] = useState<string>('');
  const [fastExpireGap, setFastExpireGap] = useState<boolean>(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Local 1-second tick solely for smooth countdown display of verification timers
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const runDemoAction = async (label: string, fn: () => Promise<void>) => {
    setActionBusy(label);
    setFeedback(null);
    try {
      await fn();
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Action failed',
      });
    } finally {
      setActionBusy(null);
    }
  };

  if (!data) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-24 rounded-lg border border-slate-800/80 bg-[#0D1829] animate-pulse"
          />
        ))}
      </div>
    );
  }

  const { stats, recent_alerts, activity_feed, active_gaps, system } = data;
  const totalVessels = Math.max(1, stats.total);

  return (
    <div className="space-y-6">
      {/* 6 Database-Backed KPI Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4">
          <div className="text-xs text-slate-400">Total Vessels</div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {stats.total}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Monitored Indian Ocean</div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4">
          <div className="text-xs text-emerald-400">Normal Vessels</div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {stats.normal}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Active AIS broadcast</div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4">
          <div className="text-xs text-amber-400">Signal Gaps</div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {stats.signal_gap}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">180s timer verifying</div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4">
          <div className="text-xs text-red-400">Suspected Dark</div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {stats.dark_vessel}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Requires human check</div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4">
          <div className="text-xs text-blue-400">Mayday Cases</div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {stats.mayday}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Rescue triage active</div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4">
          <div className="text-xs text-cyan-400">Active Patrols</div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {stats.active_patrols}
            <span className="text-sm font-normal text-slate-500">/{stats.total_patrols}</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Registered coastal units</div>
        </div>
      </section>

      {/* Demonstration Control Panel */}
      <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Demonstration Control Panel
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Trigger deterministic maritime scenarios to observe AIS gap detection, 180s countdowns,
              dead-reckoning tracks, and recovery.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Select target vessel for demo scenario"
              value={selectedMmsi}
              onChange={(e) => setSelectedMmsi(e.target.value)}
              className="rounded-md border border-slate-700 bg-[#08101E] px-3 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              <option value="">Auto-select eligible vessel</option>
              {vessels.map((v) => (
                <option key={v.mmsi} value={v.mmsi}>
                  {v.name} ({v.mmsi}) — {v.status}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={fastExpireGap}
                onChange={(e) => setFastExpireGap(e.target.checked)}
                className="rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-cyan-500"
              />
              <span>Instant expiry (skip 180s wait)</span>
            </label>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={actionBusy !== null || system.simulation_running}
            onClick={() =>
              runDemoAction('start', async () => {
                await api.startSimulation();
                setFeedback({ type: 'ok', msg: 'AIS simulation stream started.' });
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600/20 border border-emerald-500/40 px-3.5 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-600/30 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Start Simulation</span>
          </button>

          <button
            type="button"
            disabled={actionBusy !== null || !system.simulation_running}
            onClick={() =>
              runDemoAction('pause', async () => {
                await api.pauseSimulation();
                setFeedback({ type: 'ok', msg: 'AIS simulation paused.' });
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Pause className="h-3.5 w-3.5" />
            <span>Pause Simulation</span>
          </button>

          <button
            type="button"
            disabled={actionBusy !== null}
            onClick={() =>
              runDemoAction('reset', async () => {
                await api.resetSimulation();
                setSelectedMmsi('');
                setFeedback({ type: 'ok', msg: 'Simulation reset to deterministic 16-vessel baseline.' });
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Simulation</span>
          </button>

          <button
            type="button"
            disabled={actionBusy !== null}
            onClick={() =>
              runDemoAction('gap', async () => {
                const res = await api.triggerGap({
                  mmsi: selectedMmsi || undefined,
                  fastExpire: fastExpireGap,
                });
                setFeedback({
                  type: 'ok',
                  msg: fastExpireGap
                    ? `AIS gap fast-expired for ${res.vessel.name}: GhostTrack projection created.`
                    : `180s verification timer started for ${res.vessel.name} (${res.vessel.mmsi}).`,
                });
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 border border-amber-500/40 px-3.5 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/25 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
          >
            <WifiOff className="h-3.5 w-3.5" />
            <span>Trigger AIS Gap</span>
          </button>

          <button
            type="button"
            disabled={actionBusy !== null}
            onClick={() =>
              runDemoAction('mayday', async () => {
                const res = await api.triggerMayday({ mmsi: selectedMmsi || undefined });
                setFeedback({
                  type: 'ok',
                  msg: `Simulated Mayday alert recorded for ${res.vessel.name} (${res.vessel.mmsi}).`,
                });
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/15 border border-blue-500/40 px-3.5 py-2 text-xs font-medium text-blue-300 hover:bg-blue-500/25 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Siren className="h-3.5 w-3.5" />
            <span>Trigger Mayday</span>
          </button>

          <button
            type="button"
            disabled={actionBusy !== null}
            onClick={() =>
              runDemoAction('restore', async () => {
                const res = await api.restoreSignal({ mmsi: selectedMmsi || undefined });
                setFeedback({
                  type: 'ok',
                  msg: `AIS signal restored for ${res.vessel.name}; status updated to Cleared.`,
                });
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500/15 border border-cyan-500/40 px-3.5 py-2 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Restore AIS Signal</span>
          </button>

          <button
            type="button"
            disabled={actionBusy !== null}
            onClick={() =>
              runDemoAction('mpa', async () => {
                const res = await api.triggerProtectedArea({ mmsi: selectedMmsi || undefined });
                setFeedback({
                  type: 'ok',
                  msg: `${res.vessel.name} entered ${res.areaName ?? 'Marine Protected Area'}. Alert raised.`,
                });
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-red-500/15 border border-red-500/40 px-3.5 py-2 text-xs font-medium text-red-300 hover:bg-red-500/25 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Trigger Protected Area Event</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`mt-3 text-xs px-3 py-2 rounded-md border ${
              feedback.type === 'ok'
                ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200'
                : 'border-red-500/30 bg-red-500/10 text-red-200'
            }`}
          >
            {feedback.msg}
          </div>
        )}
      </section>

      {/* Active 180-Second Verification Timers (if any vessel is in Signal Gap) */}
      {active_gaps.length > 0 && (
        <section className="rounded-lg border border-amber-500/30 bg-[#141C2B] p-4">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h3 className="font-display text-sm font-semibold text-amber-300">
              Active Signal-Gap Verification Countdowns
            </h3>
            <span className="text-xs text-slate-400">
              Vessels escalate to Suspected Dark Vessel if timer reaches 0s without AIS recovery
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {active_gaps.map((gap) => {
              const secLeft = gap.verification_deadline
                ? Math.max(
                    0,
                    Math.round((new Date(gap.verification_deadline).getTime() - nowMs) / 1000)
                  )
                : gap.remaining_seconds;
              return (
                <div
                  key={gap.mmsi}
                  className="flex items-center justify-between gap-3 rounded-md border border-slate-800 bg-[#0B1322] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{gap.name}</div>
                    <div className="font-mono-tabular text-xs text-slate-400">MMSI {gap.mmsi}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular text-lg font-semibold text-amber-400">
                      {secLeft}s
                    </div>
                    <button
                      type="button"
                      onClick={() => onFocusVesselOnMap(gap.mmsi)}
                      className="text-[11px] text-cyan-400 hover:underline cursor-pointer"
                    >
                      Locate
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Two-Column Operational Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Recent Alerts Table */}
        <section className="xl:col-span-7 rounded-lg border border-slate-800/80 bg-[#0D1829] p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white">Recent Alerts</h2>
              <p className="text-xs text-slate-400">
                All alerts require human verification before operational escalation
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer whitespace-nowrap"
            >
              View All Alerts
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 pr-3">Alert</th>
                  <th className="py-2.5 pr-3">Vessel</th>
                  <th className="py-2.5 pr-3">Severity</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-xs">
                {recent_alerts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No alerts recorded yet.
                    </td>
                  </tr>
                ) : (
                  recent_alerts.map((alert) => (
                    <tr key={alert.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 pr-3 align-top">
                        <div className="font-mono-tabular font-medium text-slate-200">
                          {alert.alert_code}
                        </div>
                        <div className="text-[11px] text-slate-400">{alert.alert_type}</div>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <div className="font-medium text-white">{alert.vessel_name}</div>
                        <div className="font-mono-tabular text-[11px] text-slate-400">
                          {formatCoord(alert.latitude, alert.longitude)}
                        </div>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <SeverityText severity={alert.severity} />
                      </td>
                      <td className="py-3 pr-3 align-top capitalize text-slate-300">
                        {alert.status}
                      </td>
                      <td className="py-3 text-right align-top">
                        <button
                          type="button"
                          onClick={() => onFocusVesselOnMap(alert.mmsi)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer whitespace-nowrap"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          <span>Map</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right Column: Vessel Distribution, AIS Status & Live Activity Feed */}
        <div className="xl:col-span-5 space-y-6">
          {/* Status Distribution & System Health */}
          <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Fleet Status & System Health
              </h2>
              <span className="text-xs font-medium text-emerald-400">{system.health}</span>
            </div>

            {/* Segmented Proportion Bar */}
            <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-800 flex">
              <div
                style={{ width: `${(stats.normal / totalVessels) * 100}%` }}
                className="bg-emerald-500"
                title={`Normal: ${stats.normal}`}
              />
              <div
                style={{ width: `${(stats.signal_gap / totalVessels) * 100}%` }}
                className="bg-amber-500"
                title={`Signal Gap: ${stats.signal_gap}`}
              />
              <div
                style={{ width: `${(stats.dark_vessel / totalVessels) * 100}%` }}
                className="bg-red-500"
                title={`Suspected Dark: ${stats.dark_vessel}`}
              />
              <div
                style={{ width: `${(stats.mayday / totalVessels) * 100}%` }}
                className="bg-blue-500"
                title={`Mayday: ${stats.mayday}`}
              />
              <div
                style={{ width: `${(stats.cleared / totalVessels) * 100}%` }}
                className="bg-slate-400"
                title={`Cleared: ${stats.cleared}`}
              />
            </div>

            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
              <div className="flex items-center justify-between text-slate-300">
                <span>Normal</span>
                <span className="font-mono-tabular text-emerald-400">{stats.normal}</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Signal Gap</span>
                <span className="font-mono-tabular text-amber-400">{stats.signal_gap}</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Suspected Dark</span>
                <span className="font-mono-tabular text-red-400">{stats.dark_vessel}</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Mayday / Cleared</span>
                <span className="font-mono-tabular text-slate-200">
                  {stats.mayday} / {stats.cleared}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800/80 text-xs text-slate-400 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span>AIS Data Source:</span>
                <span className="text-slate-200 truncate">{system.ais_provider}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Last Database Sync:</span>
                <span className="font-mono-tabular text-slate-200">
                  {formatUtcTime(system.last_update)}
                </span>
              </div>
            </div>
          </section>

          {/* Live AIS Activity Feed */}
          <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold text-white">
                Live AIS Activity Feed
              </h2>
              <Radio className="h-4 w-4 text-cyan-400" />
            </div>
            <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
              {activity_feed.map((msg) => (
                <div
                  key={msg.id}
                  className="flex items-center justify-between gap-3 border-b border-slate-800/60 pb-2 text-xs last:border-b-0"
                >
                  <div className="min-w-0">
                    <div className="font-mono-tabular text-slate-200">
                      MMSI {msg.mmsi} · {msg.speed.toFixed(1)} kn
                    </div>
                    <div className="font-mono-tabular text-[11px] text-slate-400">
                      {formatCoord(msg.latitude, msg.longitude)} · {msg.message_type}
                    </div>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                    {msg.received_at.slice(11, 19)}Z
                  </span>
                </div>
              ))}
              {activity_feed.length === 0 && (
                <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                  <AlertCircle className="h-4 w-4" />
                  <span>Waiting for simulated AIS messages...</span>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
