import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BellRing, Flame, Radio, RefreshCw } from 'lucide-react';
import { fetchHotspots, fetchReports, fetchStats, updateReportStatus } from '../api/endpoints.js';
import DetailModal from '../components/DetailModal.jsx';
import UrgencyBadge from '../components/UrgencyBadge.jsx';
import { statusBadgeClass, STATUSES } from '../lib/urgencyColors.js';

const CHART_COLORS = ['#dc2626', '#2563eb', '#d97706', '#16a34a'];

export default function DashboardPage({ sseConnected, sseAlerts, pushToast }) {
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const [hotspots, setHotspots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [pendingConfirm, setPendingConfirm] = useState(null); // { reportId, prevStatus, nextStatus }

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, repRes, hsRes] = await Promise.all([
        fetchStats(),
        fetchReports({ limit: 50 }),
        fetchHotspots({ minReports: 2, limit: 8 }).catch(() => ({ hotspots: [] })),
      ]);
      setStats(statsRes && typeof statsRes === 'object' ? statsRes : null);
      setReports(Array.isArray(repRes?.data) ? repRes.data : []);
      setHotspots(Array.isArray(hsRes?.hotspots) ? hsRes.hotspots : []);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const confirmStatusUpdate = async () => {
    if (!pendingConfirm) return;
    const { reportId, prevStatus, nextStatus } = pendingConfirm;
    setPendingConfirm(null);

    // Optimistic UI update
    const snapshot = reports;
    setReports((curr) =>
      curr.map((r) => (r.reportId === reportId ? { ...r, status: nextStatus } : r))
    );

    try {
      await updateReportStatus(reportId, nextStatus, `Authority updated to ${nextStatus}`);
      pushToast?.({
        tone: 'success',
        title: 'Status Updated',
        message: `${reportId} moved from ${prevStatus} to ${nextStatus}.`,
      });
      await loadDashboard();
    } catch (err) {
      // Roll back on error
      setReports(snapshot);
      pushToast?.({
        tone: 'error',
        title: 'Status Update Rolled Back',
        message: err.message || 'Unable to update status',
      });
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-panel" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-xl bg-panel" />
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-300 bg-red-50 p-5 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-100"
      >
        <p className="font-bold">Failed to load Authority Dashboard</p>
        <p className="mt-1 text-xs">{error}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-3 inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  const damageData = Object.entries(stats?.damageDistribution || {}).map(([name, value]) => ({
    name: name
      .replace('Alligator/Transverse Crack', 'Allig./Transv.')
      .replace('Surface Deterioration', 'Deterioration'),
    value,
  }));

  const statusData = Object.entries(stats?.statusCounts || {}).map(([name, value]) => ({
    name,
    value,
  }));

  const areaData = (stats?.reportsPerArea || []).slice(0, 8);

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-panel p-4 shadow-sm">
          <span className="text-xs text-muted">Total Reports</span>
          <p className="mt-1 text-2xl font-extrabold text-ink">{stats?.totalReports ?? 0}</p>
          <span className="text-[11px] text-muted">
            {stats?.totalComplaintSubmissions ?? 0} citizen submissions
          </span>
        </div>
        <div className="rounded-xl border border-border bg-panel p-4 shadow-sm">
          <span className="text-xs text-muted">High-Priority Hazards (&ge;75)</span>
          <p className="mt-1 text-2xl font-extrabold text-red-600">
            {stats?.highPriorityCount ?? 0}
          </p>
          <span className="text-[11px] text-muted">Critical dispatch queue</span>
        </div>
        <div className="rounded-xl border border-border bg-panel p-4 shadow-sm">
          <span className="text-xs text-muted">Open Hazards</span>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">{stats?.openReports ?? 0}</p>
          <span className="text-[11px] text-muted">Reported / Verified / Scheduled</span>
        </div>
        <div className="rounded-xl border border-border bg-panel p-4 shadow-sm">
          <span className="text-xs text-muted">Fixed Hazards</span>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600">
            {stats?.fixedReports ?? 0}
          </p>
          <span className="text-[11px] text-muted">Completed &amp; closed</span>
        </div>
      </div>

      {/* Charts & Live SSE Alerts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          <div className="rounded-xl border border-border bg-panel p-4 shadow-sm">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
              Damage-Type Distribution
            </h2>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={damageData} margin={{ top: 8, right: 8, left: -18, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#64748b33" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-12} textAnchor="end" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {damageData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-panel p-4 shadow-sm">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
              Status Counts
            </h2>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={40}
                    outerRadius={70}
                    paddingAngle={3}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {statusData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-panel p-4 shadow-sm sm:col-span-2">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
              Reports per Area
            </h2>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={areaData} margin={{ top: 8, right: 12, left: -16, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#64748b33" />
                  <XAxis dataKey="area" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Total" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="openCount" name="Open" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Live SSE Alerts + Hotspots */}
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-panel p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink">
                <BellRing className="h-4 w-4 text-red-600" /> Live SSE Alerts
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  sseConnected
                    ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
                    : 'bg-surface text-muted'
                }`}
              >
                <Radio className="h-3 w-3" /> {sseConnected ? 'LIVE' : 'CONNECTING'}
              </span>
            </div>

            {sseAlerts.length === 0 ? (
              <p className="mt-3 text-xs text-muted">
                Listening on <code>/api/stream</code> for high-urgency (&ge;75), cluster growth,
                and aging escalations.
              </p>
            ) : (
              <ul className="mt-3 max-h-60 space-y-2 overflow-y-auto text-xs">
                {sseAlerts.map((a) => (
                  <li key={a.id} className="rounded-lg border border-border bg-surface p-2.5">
                    <div className="flex items-center justify-between font-bold text-ink">
                      <span className="uppercase text-red-600 dark:text-red-400">{a.event}</span>
                      <span className="text-[10px] font-normal text-muted">
                        {new Date(a.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-ink">
                      {a.message ||
                        `${a.reportId} (${a.defectType || a.status}) · Score ${
                          a.urgencyScore ?? '—'
                        }`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {hotspots.length > 0 && (
            <div className="rounded-xl border border-border bg-panel p-4 shadow-sm">
              <h2 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink">
                <Flame className="h-4 w-4 text-amber-600" /> 200 m Recurring Hotspots
              </h2>
              <ul className="space-y-1.5 text-xs">
                {hotspots.map((h) => (
                  <li
                    key={h.cellId}
                    className="flex items-center justify-between rounded-lg bg-surface px-2.5 py-1.5"
                  >
                    <div>
                      <span className="font-bold text-ink">{h.areas.join(', ') || h.cellId}</span>
                      <span className="block text-[10px] text-muted">
                        {h.dominantDefectType} · {h.totalSubmissions} submissions
                      </span>
                    </div>
                    <UrgencyBadge score={h.maxUrgencyScore} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Banner for Optimistic Status Update */}
      {pendingConfirm && (
        <div
          role="alertdialog"
          aria-label="Confirm status change"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-xs text-blue-950 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-100"
        >
          <span>
            Confirm changing <strong>{pendingConfirm.reportId}</strong> from{' '}
            <strong>{pendingConfirm.prevStatus}</strong> to{' '}
            <strong>{pendingConfirm.nextStatus}</strong>?
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPendingConfirm(null)}
              className="rounded-lg border border-border bg-panel px-3 py-1 font-semibold text-ink"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmStatusUpdate}
              className="rounded-lg bg-blue-600 px-3 py-1 font-bold text-white hover:bg-blue-700"
            >
              Confirm Update
            </button>
          </div>
        </div>
      )}

      {/* Status Management Table */}
      <div className="rounded-xl border border-border bg-panel shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-extrabold text-ink">Hazard Triage &amp; Status Control</h2>
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-ink hover:border-blue-400"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface text-[11px] uppercase text-muted">
              <tr>
                <th className="px-4 py-2.5">Hazard</th>
                <th className="px-4 py-2.5">Area</th>
                <th className="px-4 py-2.5">Urgency</th>
                <th className="px-4 py-2.5">Reports</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Change Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {reports.map((r) => {
                const score = r.urgencyScore ?? r.urgency?.score ?? 0;
                return (
                  <tr key={r.reportId} className="hover:bg-surface/60">
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedReportId(r.reportId)}
                        className="font-bold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {r.reportId}
                      </button>
                      <span className="block text-[11px] text-muted">
                        {r.detection?.defectType} · {r.detection?.severity}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-ink">{r.area}</td>
                    <td className="px-4 py-2.5">
                      <UrgencyBadge score={score} />
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-ink">{r.reportCount}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(
                          r.status
                        )}`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        aria-label={`Change status for ${r.reportId}`}
                        value={r.status}
                        onChange={(e) => {
                          if (e.target.value !== r.status) {
                            setPendingConfirm({
                              reportId: r.reportId,
                              prevStatus: r.status,
                              nextStatus: e.target.value,
                            });
                          }
                        }}
                        className="rounded-lg border border-border bg-surface px-2 py-1 text-xs text-ink"
                      >
                        {STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <DetailModal
        reportId={selectedReportId}
        onClose={() => setSelectedReportId(null)}
        onUpdated={loadDashboard}
      />
    </div>
  );
}
