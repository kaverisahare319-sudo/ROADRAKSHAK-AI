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
import {
  AlertOctagon,
  BellRing,
  CheckCircle2,
  Flame,
  Loader2,
  Lock,
  Radio,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchHotspots, fetchReports, fetchStats, updateReportStatus } from '../lib/api.js';
import { statusBadgeClass, STATUSES, urgencyMeta } from '../lib/urgency.js';

const CHART_COLORS = ['#dc2626', '#2563eb', '#d97706', '#16a34a'];

export default function AuthorityDashboard({
  sseConnected,
  sseAlerts,
  onSelectReport,
  onOpenLogin,
  onDataChanged,
}) {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const [hotspots, setHotspots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [actionError, setActionError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, reportsRes, hotspotsRes] = await Promise.all([
        fetchStats(),
        fetchReports({ limit: 50 }),
        fetchHotspots({ minReports: 2, limit: 8 }).catch(() => ({ hotspots: [] })),
      ]);
      setStats(statsRes);
      setReports(reportsRes.data || []);
      setHotspots(hotspotsRes.hotspots || []);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleStatusChange = async (reportId, nextStatus) => {
    setUpdatingId(reportId);
    setActionError('');
    try {
      await updateReportStatus(reportId, nextStatus, `Dashboard transition to ${nextStatus}`);
      await loadDashboard();
      onDataChanged?.();
    } catch (err) {
      setActionError(err.message || 'Status update failed');
    } finally {
      setUpdatingId('');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" /> Loading authority analytics...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        <p className="font-bold">Dashboard Error</p>
        <p className="mt-1 text-xs">{error}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-3 inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  const damageData = Object.entries(stats?.damageDistribution || {}).map(([name, value]) => ({
    name: name.replace('Alligator/Transverse Crack', 'Allig./Transv.').replace('Surface Deterioration', 'Deterioration'),
    value,
  }));

  const statusData = Object.entries(stats?.statusCounts || {}).map(([name, value]) => ({
    name,
    value,
  }));

  const areaData = (stats?.reportsPerArea || []).slice(0, 8);

  return (
    <div className="space-y-4">
      {/* Authority role notice if logged out or citizen */}
      {user?.role !== 'authority' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-amber-700" />
            <span>
              Viewing analytics in read-only mode. Sign in with an <strong>Authority</strong>{' '}
              account to change hazard statuses.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenLogin}
            className="rounded-lg bg-amber-700 px-3 py-1.5 font-semibold text-white hover:bg-amber-800"
          >
            Sign In as Authority
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500">Tracked Hazards</span>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{stats?.totalReports ?? 0}</p>
          <span className="text-[11px] text-slate-500">
            {stats?.totalComplaintSubmissions ?? 0} total citizen reports
          </span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500">High Priority (&ge;75)</span>
          <p className="mt-1 text-2xl font-extrabold text-red-600">
            {stats?.highPriorityCount ?? 0}
          </p>
          <span className="text-[11px] text-slate-500">Immediate dispatch recommended</span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500">Open Hazards</span>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">{stats?.openReports ?? 0}</p>
          <span className="text-[11px] text-slate-500">Active in Priority Queue</span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500">Repaired (Fixed)</span>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600">
            {stats?.fixedReports ?? 0}
          </p>
          <span className="text-[11px] text-slate-500">Closed from active queue</span>
        </div>
      </div>

      {/* Charts + Live SSE Alerts */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Damage & Status Charts */}
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
              Damage Type Distribution
            </h3>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={damageData} margin={{ top: 8, right: 8, left: -18, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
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

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
              Workflow Status Counts
            </h3>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={72}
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

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-2">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
              Reports per Area (Nagpur Stretches)
            </h3>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={areaData} margin={{ top: 8, right: 12, left: -16, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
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

        {/* Live SSE Feed + Recurring Hotspots */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                <BellRing className="h-4 w-4 text-red-600" />
                Live SSE Alerts
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  sseConnected ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                }`}
              >
                <Radio className="h-3 w-3" />
                {sseConnected ? 'LIVE' : 'CONNECTING'}
              </span>
            </div>

            {sseAlerts.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                Listening to <code>/api/stream</code> for high-urgency (&ge;75), cluster growth,
                and aging escalation alerts...
              </p>
            ) : (
              <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto text-xs">
                {sseAlerts.map((alert, idx) => (
                  <li
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-2.5"
                  >
                    <div className="flex items-center justify-between font-bold text-slate-800">
                      <span className="uppercase text-red-700">{alert.event}</span>
                      <span className="text-[10px] font-normal text-slate-500">
                        {new Date(alert.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-700">
                      {alert.message ||
                        `${alert.reportId} (${alert.defectType || alert.status}) · Score ${
                          alert.urgencyScore ?? '—'
                        }`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {hotspots.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                <Flame className="h-4 w-4 text-amber-600" />
                200 m Recurring Hotspots
              </h3>
              <ul className="space-y-1.5 text-xs">
                {hotspots.map((h) => (
                  <li
                    key={h.cellId}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">
                        {h.areas.join(', ') || h.cellId}
                      </span>
                      <span className="block text-[10px] text-slate-500">
                        {h.dominantDefectType} · {h.totalSubmissions} submissions
                      </span>
                    </div>
                    <span className="font-bold text-red-700">{h.maxUrgencyScore}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Hazard Management Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-900">Hazard Triage & Status Control</h3>
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {actionError && (
          <div className="m-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            <AlertOctagon className="h-4 w-4 shrink-0" /> {actionError}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Hazard</th>
                <th className="px-4 py-2.5">Area</th>
                <th className="px-4 py-2.5">Urgency</th>
                <th className="px-4 py-2.5">Reports</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {reports.map((r) => {
                const score = r.urgencyScore ?? r.urgency?.score ?? 0;
                const meta = urgencyMeta(score);
                return (
                  <tr key={r.reportId} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectReport?.(r.reportId)}
                        className="font-bold text-blue-700 hover:underline"
                      >
                        {r.reportId}
                      </button>
                      <span className="block text-[11px] text-slate-500">
                        {r.detection?.defectType} · {r.detection?.severity}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{r.area}</td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${meta.bgClass}`}>
                        {score} · {meta.band}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-700">{r.reportCount}</td>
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
                      {user?.role === 'authority' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <select
                            value={r.status}
                            disabled={updatingId === r.reportId}
                            onChange={(e) => handleStatusChange(r.reportId, e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            {STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                          {updatingId === r.reportId && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <CheckCircle2 className="h-3 w-3" /> Authority only
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
