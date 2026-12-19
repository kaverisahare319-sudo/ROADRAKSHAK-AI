import { useCallback, useEffect, useState } from 'react';
import {
  fetchHotspots,
  fetchQueue,
  fetchReports,
  getRainOverride,
  setRainOverride,
  updateReportStatus,
} from '../api/endpoints.js';

export function useReports({ filters = {}, queueFilters = {} } = {}) {
  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState('');

  const [queueItems, setQueueItems] = useState([]);
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState('');

  const [hotspots, setHotspots] = useState([]);
  const [rainOverride, setRainOverrideState] = useState(false);
  const [rainBusy, setRainBusy] = useState(false);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    setReportsError('');
    try {
      const [repRes, ovRes, hsRes] = await Promise.all([
        fetchReports({
          limit: 100,
          status: filters.status || undefined,
          severity: filters.severity || undefined,
          defectType: filters.defectType || undefined,
          minUrgency: filters.minUrgency > 0 ? filters.minUrgency : undefined,
        }),
        getRainOverride().catch(() => ({ rainOverride: false })),
        fetchHotspots({ minReports: 2, limit: 50 }).catch(() => ({ hotspots: [] })),
      ]);
      setReports(Array.isArray(repRes?.data) ? repRes.data : []);
      setRainOverrideState(Boolean(ovRes?.rainOverride));
      setHotspots(Array.isArray(hsRes?.hotspots) ? hsRes.hotspots : []);
    } catch (err) {
      setReportsError(err.message || 'Failed to load road hazards');
    } finally {
      setReportsLoading(false);
    }
  }, [filters.status, filters.severity, filters.defectType, filters.minUrgency]);

  const loadQueue = useCallback(
    async (overrideArg) => {
      setQueueLoading(true);
      setQueueError('');
      try {
        const res = await fetchQueue({
          limit: 100,
          area: queueFilters.area?.trim() || undefined,
          defectType: queueFilters.defectType || undefined,
          rainOverride: typeof overrideArg === 'boolean' ? overrideArg : rainOverride,
        });
        setQueueItems(Array.isArray(res?.items) ? res.items : []);
      } catch (err) {
        setQueueError(err.message || 'Failed to load priority queue');
      } finally {
        setQueueLoading(false);
      }
    },
    [queueFilters.area, queueFilters.defectType, rainOverride]
  );

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const toggleRainMode = useCallback(async () => {
    setRainBusy(true);
    try {
      const next = !rainOverride;
      await setRainOverride(next);
      setRainOverrideState(next);
      await Promise.all([loadReports(), loadQueue(next)]);
      return next;
    } finally {
      setRainBusy(false);
    }
  }, [rainOverride, loadReports, loadQueue]);

  const optimisticStatusChange = useCallback(
    async (reportId, nextStatus, note = '') => {
      const prevReports = reports;
      const prevQueue = queueItems;

      setReports((curr) =>
        curr.map((r) => (r.reportId === reportId ? { ...r, status: nextStatus } : r))
      );
      if (nextStatus === 'Fixed') {
        setQueueItems((curr) => curr.filter((q) => q.reportId !== reportId));
      } else {
        setQueueItems((curr) =>
          curr.map((q) => (q.reportId === reportId ? { ...q, status: nextStatus } : q))
        );
      }

      try {
        const res = await updateReportStatus(reportId, nextStatus, note);
        await Promise.all([loadReports(), loadQueue()]);
        return res;
      } catch (err) {
        setReports(prevReports);
        setQueueItems(prevQueue);
        throw err;
      }
    },
    [reports, queueItems, loadReports, loadQueue]
  );

  return {
    reports,
    reportsLoading,
    reportsError,
    queueItems,
    queueLoading,
    queueError,
    hotspots,
    rainOverride,
    rainBusy,
    loadReports,
    loadQueue,
    toggleRainMode,
    optimisticStatusChange,
  };
}
