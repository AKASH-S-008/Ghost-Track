import { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { api } from '../api';
import type { AnalyticsData } from '../types';

export function AnalyticsView() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const statusCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trendCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const alertTypeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const patrolCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getAnalytics()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => console.error('Analytics load error:', err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!data) return;

    const charts: Chart[] = [];
    const gridColor = 'rgba(148, 163, 184, 0.12)';
    const tickColor = '#94A3B8';

    // 1. Vessel Status Distribution Doughnut
    if (statusCanvasRef.current) {
      charts.push(
        new Chart(statusCanvasRef.current, {
          type: 'doughnut',
          data: {
            labels: ['Normal', 'Signal Gap', 'Suspected Dark', 'Mayday', 'Cleared'],
            datasets: [
              {
                data: [
                  data.status_distribution.normal,
                  data.status_distribution.signal_gap,
                  data.status_distribution.dark_vessel,
                  data.status_distribution.mayday,
                  data.status_distribution.cleared,
                ],
                backgroundColor: ['#10B981', '#F59E0B', '#EF4444', '#3B82F6', '#94A3B8'],
                borderColor: '#0D1829',
                borderWidth: 2,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                position: 'right',
                labels: { color: '#CBD5E1', boxWidth: 12, font: { size: 11 } },
              },
            },
          },
        })
      );
    }

    // 2. Daily Incident Trends Line Chart
    if (trendCanvasRef.current) {
      charts.push(
        new Chart(trendCanvasRef.current, {
          type: 'line',
          data: {
            labels: data.daily_trends.map((d) => d.day),
            datasets: [
              {
                label: 'AIS Gaps',
                data: data.daily_trends.map((d) => d.ais_gaps),
                borderColor: '#F59E0B',
                backgroundColor: 'rgba(245, 158, 11, 0.15)',
                tension: 0.3,
                fill: true,
              },
              {
                label: 'Suspected Dark Vessels',
                data: data.daily_trends.map((d) => d.dark_vessels),
                borderColor: '#EF4444',
                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                tension: 0.3,
                fill: true,
              },
              {
                label: 'Cleared Incidents',
                data: data.daily_trends.map((d) => d.cleared),
                borderColor: '#10B981',
                tension: 0.3,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { grid: { color: gridColor }, ticks: { color: tickColor } },
              y: {
                beginAtZero: true,
                grid: { color: gridColor },
                ticks: { color: tickColor, precision: 0 },
              },
            },
            plugins: {
              legend: { labels: { color: '#CBD5E1', boxWidth: 12, font: { size: 11 } } },
            },
          },
        })
      );
    }

    // 3. Alert & Protected-Area Breakdown Bar Chart
    if (alertTypeCanvasRef.current) {
      charts.push(
        new Chart(alertTypeCanvasRef.current, {
          type: 'bar',
          data: {
            labels: ['AIS Gap', 'Dark Vessel', 'Protected Area', 'Recovered', 'Mayday'],
            datasets: [
              {
                label: 'Recorded Events',
                data: [
                  data.alert_breakdown.AIS_GAP ?? 0,
                  data.alert_breakdown.DARK_VESSEL ?? 0,
                  data.alert_breakdown.PROTECTED_AREA ?? 0,
                  data.alert_breakdown.SIGNAL_RECOVERED ?? 0,
                  data.alert_breakdown.MAYDAY_VERIFIED ?? 0,
                ],
                backgroundColor: ['#F59E0B', '#EF4444', '#22D3EE', '#94A3B8', '#3B82F6'],
                borderRadius: 4,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { grid: { display: false }, ticks: { color: tickColor } },
              y: {
                beginAtZero: true,
                grid: { color: gridColor },
                ticks: { color: tickColor, precision: 0 },
              },
            },
            plugins: {
              legend: { display: false },
            },
          },
        })
      );
    }

    // 4. Patrol Unit Speed & Readiness Chart
    if (patrolCanvasRef.current) {
      charts.push(
        new Chart(patrolCanvasRef.current, {
          type: 'bar',
          data: {
            labels: data.patrol_readiness.map((p) => p.name),
            datasets: [
              {
                label: 'Patrol Speed (knots)',
                data: data.patrol_readiness.map((p) => p.speed_knots),
                backgroundColor: data.patrol_readiness.map((p) =>
                  p.availability === 'available' ? '#06B6D4' : '#475569'
                ),
                borderRadius: 4,
              },
            ],
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { beginAtZero: true, grid: { color: gridColor }, ticks: { color: tickColor } },
              y: { grid: { display: false }, ticks: { color: tickColor } },
            },
            plugins: {
              legend: { labels: { color: '#CBD5E1', font: { size: 11 } } },
            },
          },
        })
      );
    }

    return () => {
      for (const c of charts) c.destroy();
    };
  }, [data]);

  if (loading || !data) {
    return (
      <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-8 text-center text-sm text-slate-400">
        Loading SQLite analytics...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-cyan-500/30 bg-[#0D1829] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-cyan-300 font-medium">
          Simulated Demonstration Dataset — Powered by SQLite Surveillance Records
        </span>
        <span className="text-slate-400">
          Metrics update dynamically as demonstration scenarios run
        </span>
      </div>

      {/* Summary Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4">
          <div className="text-xs text-slate-400">Total Monitored</div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-semibold text-white">
            {data.summary.total_monitored}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4">
          <div className="text-xs text-amber-400">AIS Gaps Logged</div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-semibold text-white">
            {data.summary.ais_gaps}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4">
          <div className="text-xs text-red-400">Suspected Dark Vessels</div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-semibold text-white">
            {data.summary.suspected_dark_vessels}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4">
          <div className="text-xs text-emerald-400">Cleared Incidents</div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-semibold text-white">
            {data.summary.cleared_incidents}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-4">
          <div className="text-xs text-cyan-400">Protected-Area Events</div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-semibold text-white">
            {data.summary.protected_area_incidents}
          </div>
        </div>
      </section>

      {/* 4 Chart.js Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-5">
          <h2 className="font-display text-sm font-semibold text-white mb-4">
            Vessel Status Distribution
          </h2>
          <div className="h-64">
            <canvas ref={statusCanvasRef} />
          </div>
        </section>

        <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-5">
          <h2 className="font-display text-sm font-semibold text-white mb-4">
            Daily Incident & Signal Gap Trends
          </h2>
          <div className="h-64">
            <canvas ref={trendCanvasRef} />
          </div>
        </section>

        <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-5">
          <h2 className="font-display text-sm font-semibold text-white mb-4">
            Alert Categories & Protected-Area Incursions
          </h2>
          <div className="h-64">
            <canvas ref={alertTypeCanvasRef} />
          </div>
        </section>

        <section className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-5">
          <h2 className="font-display text-sm font-semibold text-white mb-4">
            Patrol Fleet Speed & Availability (Cyan = Available)
          </h2>
          <div className="h-64">
            <canvas ref={patrolCanvasRef} />
          </div>
        </section>
      </div>
    </div>
  );
}
