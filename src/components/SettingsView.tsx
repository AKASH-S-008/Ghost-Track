import { useEffect, useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { api } from '../api';
import type { SystemSettings } from '../types';

interface SettingsViewProps {
  onSettingsUpdated: (s: SystemSettings) => void;
}

const DEFAULT_FORM: SystemSettings = {
  ais_timeout_sec: '180',
  verification_duration_sec: '180',
  map_default_lat: '10.2',
  map_default_lon: '77.5',
  map_default_zoom: '5',
  alert_on_gap: 'true',
  alert_on_protected_area: 'true',
  alert_on_recovery: 'true',
  demo_mode: 'true',
  simulation_speed: '1',
  refresh_interval_sec: '3',
};

export function SettingsView({ onSettingsUpdated }: SettingsViewProps) {
  const [form, setForm] = useState<SystemSettings>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => setForm(res.settings))
      .catch((err) => console.error('Failed to load settings:', err));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await api.saveSettings(form);
      setForm(res.settings);
      onSettingsUpdated(res.settings);
      setStatusMsg('System settings saved to SQLite.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setSaving(true);
    try {
      const res = await api.saveSettings(DEFAULT_FORM);
      setForm(res.settings);
      onSettingsUpdated(res.settings);
      setStatusMsg('Restored sensible default settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-4xl space-y-6">
      <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-6 space-y-5">
        <div className="border-b border-slate-800 pb-4">
          <h2 className="font-display text-base font-semibold text-white">
            AIS Detection & Verification Timers
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Configure how long GhostTrack waits before flagging silent vessels for dead-reckoning
            estimation.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs">
          <label className="space-y-1.5">
            <span className="block font-medium text-slate-300">AIS Timeout (seconds)</span>
            <input
              type="number"
              min={30}
              max={1800}
              value={form.ais_timeout_sec}
              onChange={(e) => setForm({ ...form, ais_timeout_sec: e.target.value })}
              className="w-full rounded-md border border-slate-700 bg-[#08101E] px-3 py-2 font-mono-tabular text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="block font-medium text-slate-300">
              Verification Duration (seconds)
            </span>
            <input
              type="number"
              min={30}
              max={1800}
              value={form.verification_duration_sec}
              onChange={(e) => setForm({ ...form, verification_duration_sec: e.target.value })}
              className="w-full rounded-md border border-slate-700 bg-[#08101E] px-3 py-2 font-mono-tabular text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="block font-medium text-slate-300">
              Dashboard Refresh Interval (sec)
            </span>
            <input
              type="number"
              min={2}
              max={60}
              value={form.refresh_interval_sec}
              onChange={(e) => setForm({ ...form, refresh_interval_sec: e.target.value })}
              className="w-full rounded-md border border-slate-700 bg-[#08101E] px-3 py-2 font-mono-tabular text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>
        </div>
      </section>

      <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-6 space-y-5">
        <div className="border-b border-slate-800 pb-4">
          <h2 className="font-display text-base font-semibold text-white">
            Map Center & Simulation Behavior
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Default Indian Ocean viewport coordinates and demonstration playback rate.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-5 text-xs">
          <label className="space-y-1.5">
            <span className="block font-medium text-slate-300">Default Latitude</span>
            <input
              type="number"
              step="0.1"
              value={form.map_default_lat}
              onChange={(e) => setForm({ ...form, map_default_lat: e.target.value })}
              className="w-full rounded-md border border-slate-700 bg-[#08101E] px-3 py-2 font-mono-tabular text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="block font-medium text-slate-300">Default Longitude</span>
            <input
              type="number"
              step="0.1"
              value={form.map_default_lon}
              onChange={(e) => setForm({ ...form, map_default_lon: e.target.value })}
              className="w-full rounded-md border border-slate-700 bg-[#08101E] px-3 py-2 font-mono-tabular text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="block font-medium text-slate-300">Default Zoom</span>
            <input
              type="number"
              min={3}
              max={12}
              value={form.map_default_zoom}
              onChange={(e) => setForm({ ...form, map_default_zoom: e.target.value })}
              className="w-full rounded-md border border-slate-700 bg-[#08101E] px-3 py-2 font-mono-tabular text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="block font-medium text-slate-300">Simulation Speed</span>
            <select
              value={form.simulation_speed}
              onChange={(e) => setForm({ ...form, simulation_speed: e.target.value })}
              className="w-full rounded-md border border-slate-700 bg-[#08101E] px-3 py-2 text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value="1">1x (Real-Time 180s)</option>
              <option value="3">3x (60s Demo Timer)</option>
              <option value="6">6x (30s Demo Timer)</option>
            </select>
          </label>
        </div>

        <div className="pt-2 space-y-3 text-xs">
          <div className="font-medium text-slate-300">Alert Preferences</div>
          <div className="flex flex-wrap gap-6">
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.alert_on_gap === 'true'}
                onChange={(e) =>
                  setForm({ ...form, alert_on_gap: e.target.checked ? 'true' : 'false' })
                }
                className="rounded border-slate-600 bg-slate-900 text-cyan-500"
              />
              <span>Notify on AIS Signal Gap</span>
            </label>

            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.alert_on_protected_area === 'true'}
                onChange={(e) =>
                  setForm({
                    ...form,
                    alert_on_protected_area: e.target.checked ? 'true' : 'false',
                  })
                }
                className="rounded border-slate-600 bg-slate-900 text-cyan-500"
              />
              <span>Notify on Marine Protected Area Entry</span>
            </label>

            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.alert_on_recovery === 'true'}
                onChange={(e) =>
                  setForm({ ...form, alert_on_recovery: e.target.checked ? 'true' : 'false' })
                }
                className="rounded border-slate-600 bg-slate-900 text-cyan-500"
              />
              <span>Notify on AIS Signal Recovery</span>
            </label>

            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.demo_mode === 'true'}
                onChange={(e) =>
                  setForm({ ...form, demo_mode: e.target.checked ? 'true' : 'false' })
                }
                className="rounded border-slate-600 bg-slate-900 text-cyan-500"
              />
              <span>Demonstration Mode Enabled</span>
            </label>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Settings</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-[#0D1829] px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-slate-600 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Defaults</span>
          </button>
        </div>

        {statusMsg && <span className="text-xs text-cyan-300">{statusMsg}</span>}
      </div>
    </form>
  );
}
