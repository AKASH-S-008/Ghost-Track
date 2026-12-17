import { useEffect, useState } from 'react';
import { ArrowUpDown, MapPin, Search, X } from 'lucide-react';
import { api } from '../api';
import type { AISMessage, AlertItem, GhostTrackItem, PatrolUnit, Vessel } from '../types';
import { formatCoord, formatUtcTime } from '../types';
import { StatusText } from './StatusText';

interface VesselRegistryViewProps {
  onFocusVesselOnMap: (mmsi: string) => void;
}

export function VesselRegistryView({ onFocusVesselOnMap }: VesselRegistryViewProps) {
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [loading, setLoading] = useState(true);

  const [detail, setDetail] = useState<{
    vessel: Vessel;
    history: AISMessage[];
    ghost_track: GhostTrackItem | null;
    alerts: AlertItem[];
    nearby_patrols: PatrolUnit[];
  } | null>(null);

  const loadVessels = async () => {
    try {
      const res = await api.getVessels({
        search,
        status: statusFilter,
        sort: sortBy,
      });
      setVessels(res.vessels);
    } catch (err) {
      console.error('Failed to load vessels:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVessels();
  }, [search, statusFilter, sortBy]);

  const openDetail = async (mmsi: string) => {
    try {
      const res = await api.getVesselDetail(mmsi);
      setDetail(res);
    } catch (err) {
      console.error('Failed to load vessel detail:', err);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter & Search Bar */}
      <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by MMSI, vessel name, or flag country..."
            className="w-full rounded-md border border-slate-700 bg-[#08101E] pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-md bg-[#08101E] border border-slate-800 p-1">
            {[
              { id: 'all', label: 'All' },
              { id: 'normal', label: 'Normal' },
              { id: 'signal_gap', label: 'Signal Gap' },
              { id: 'dark_vessel', label: 'Dark' },
              { id: 'mayday', label: 'Mayday' },
              { id: 'cleared', label: 'Cleared' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-2">
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="Sort vessels"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-md border border-slate-700 bg-[#08101E] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              <option value="name">Sort: Vessel Name</option>
              <option value="speed_desc">Sort: Speed (High to Low)</option>
              <option value="speed_asc">Sort: Speed (Low to High)</option>
              <option value="recent">Sort: Latest AIS</option>
            </select>
          </div>
        </div>
      </section>

      {/* Vessel Data Grid */}
      <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0A1322] text-[11px] font-medium text-slate-400">
                <th className="py-3 px-4">MMSI</th>
                <th className="py-3 px-4">Vessel Name</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Flag</th>
                <th className="py-3 px-4">Position</th>
                <th className="py-3 px-4 text-right">Speed</th>
                <th className="py-3 px-4 text-right">Heading</th>
                <th className="py-3 px-4">Last AIS</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    Loading vessel registry...
                  </td>
                </tr>
              ) : vessels.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    No vessels match the current search or status filter.
                  </td>
                </tr>
              ) : (
                vessels.map((v) => (
                  <tr
                    key={v.mmsi}
                    onClick={() => openDetail(v.mmsi)}
                    className="hover:bg-slate-800/35 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono-tabular text-cyan-300">{v.mmsi}</td>
                    <td className="py-3 px-4 font-medium text-white whitespace-nowrap">
                      {v.name}
                    </td>
                    <td className="py-3 px-4 text-slate-300 whitespace-nowrap">{v.vessel_type}</td>
                    <td className="py-3 px-4 text-slate-300 whitespace-nowrap">{v.flag_country}</td>
                    <td className="py-3 px-4 font-mono-tabular text-slate-300 whitespace-nowrap">
                      {formatCoord(v.latitude, v.longitude)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-right text-slate-200 whitespace-nowrap">
                      {v.speed.toFixed(1)} kn
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-right text-slate-300 whitespace-nowrap">
                      {v.heading}°
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-slate-400 whitespace-nowrap">
                      {v.last_ais_message.slice(11, 19)} UTC
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusText status={v.status} />
                    </td>
                    <td
                      className="py-3 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onFocusVesselOnMap(v.mmsi)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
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

      {/* Vessel Detail & Movement History Drawer */}
      {detail && (
        <section className="rounded-lg border border-cyan-500/30 bg-[#0D1829] p-5 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="font-display text-lg font-semibold text-white">
                  {detail.vessel.name}
                </h2>
                <StatusText status={detail.vessel.status} />
              </div>
              <p className="mt-1 font-mono-tabular text-xs text-slate-400">
                MMSI {detail.vessel.mmsi} · {detail.vessel.vessel_type} · Flag:{' '}
                {detail.vessel.flag_country} · Expected Interval:{' '}
                {detail.vessel.expected_interval_sec}s
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDetail(null)}
              aria-label="Close vessel details"
              className="p-1.5 rounded-md border border-slate-700 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-semibold text-slate-300 mb-3">
                AIS Movement History (Recent Transmissions)
              </h3>
              <div className="max-h-56 overflow-y-auto border border-slate-800 rounded-md">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#09111E] border-b border-slate-800 text-slate-400">
                      <th className="py-2 px-3">Timestamp</th>
                      <th className="py-2 px-3">Coordinates</th>
                      <th className="py-2 px-3 text-right">Speed</th>
                      <th className="py-2 px-3 text-right">Hdg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono-tabular">
                    {detail.history.map((h) => (
                      <tr key={h.id}>
                        <td className="py-1.5 px-3 text-slate-300">
                          {formatUtcTime(h.received_at).slice(11, 19)}Z
                        </td>
                        <td className="py-1.5 px-3 text-slate-200">
                          {formatCoord(h.latitude, h.longitude)}
                        </td>
                        <td className="py-1.5 px-3 text-right text-slate-300">
                          {h.speed.toFixed(1)} kn
                        </td>
                        <td className="py-1.5 px-3 text-right text-slate-400">{h.heading}°</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-4">
              {detail.ghost_track && (
                <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3.5 text-xs space-y-1">
                  <div className="font-semibold text-red-300">
                    Dead-Reckoning Estimate (Requires Verification)
                  </div>
                  <div className="font-mono-tabular text-slate-200">
                    Estimated Location:{' '}
                    {formatCoord(detail.ghost_track.predicted_lat, detail.ghost_track.predicted_lon)}
                  </div>
                  <div className="font-mono-tabular text-slate-300">
                    Uncertainty: {detail.ghost_track.uncertainty_radius_nm} nm · Elapsed:{' '}
                    {Math.round(detail.ghost_track.elapsed_seconds / 60)} min
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-2">
                  Nearby Registered Patrol Units
                </h3>
                <div className="space-y-2">
                  {detail.nearby_patrols.slice(0, 3).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-md border border-slate-800 bg-[#08101E] px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-medium text-white">{p.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {p.home_port} · {p.availability}
                        </div>
                      </div>
                      <div className="text-right font-mono-tabular">
                        <div className="text-cyan-300">{p.distance_nm ?? '--'} nm</div>
                        {p.is_recommended && (
                          <div className="text-[10px] text-emerald-400">Recommended Nearest</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
