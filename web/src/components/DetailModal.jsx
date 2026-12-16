import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ImageOff,
  Layers,
  Loader2,
  MapPin,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { getMediaUrl } from '../api/client.js';
import { fetchReportDetail, updateReportStatus, verifyRepair } from '../api/endpoints.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { formatCoords, formatTimestamp, parseBreakdownTerms } from '../lib/formatters.js';
import {
  getUrgencyMeta,
  severityBadgeClass,
  statusBadgeClass,
  STATUSES,
} from '../lib/urgencyColors.js';
import EngineBadge from './EngineBadge.jsx';
import UrgencyBadge from './UrgencyBadge.jsx';

export default function DetailModal({ reportId, onClose, onUpdated }) {
  const { user } = useAuth();
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);

  const [report, setReport] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [imgLoading, setImgLoading] = useState(false);
  const [imgError, setImgError] = useState(false);

  const [nextStatus, setNextStatus] = useState('Verified');
  const [statusNote, setStatusNote] = useState('');
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState('');

  const [afterFile, setAfterFile] = useState(null);
  const [repairNotes, setRepairNotes] = useState('');
  const [markFixed, setMarkFixed] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  const load = useCallback(async () => {
    if (!reportId) return;
    setLoading(true);
    setError('');
    setImgError(false);
    try {
      const res = await fetchReportDetail(reportId);
      setReport(res.report);
      setHistory(res.history || []);
      setNextStatus(res.report?.status || 'Reported');
      setImgLoading(Boolean(res.report?.imageUrl));
    } catch (err) {
      setError(err.message || 'Unable to load hazard details');
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useEffect(() => {
    load();
  }, [load]);

  // Focus trap + Esc to close
  useEffect(() => {
    if (!reportId) return;
    const prevActive = document.activeElement;
    closeBtnRef.current?.focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (prevActive && typeof prevActive.focus === 'function') {
        prevActive.focus();
      }
    };
  }, [reportId, onClose]);

  if (!reportId) return null;

  // Data integrity: never synthesize fake confidence, breakdown, or coordinates
  const detection = report?.detection || null;
  const isSimulated = detection?.engine !== 'yolo';
  const rawConfidence = detection?.confidence;
  const hasConfidence = typeof rawConfidence === 'number' && Number.isFinite(rawConfidence);
  const confidencePct = hasConfidence ? Math.round(rawConfidence * 100) : null;

  const breakdownEntries =
    detection?.breakdown && typeof detection.breakdown === 'object'
      ? Object.entries(detection.breakdown)
          .filter(([, prob]) => typeof prob === 'number' && Number.isFinite(prob))
          .sort((a, b) => Number(b[1]) - Number(a[1]))
      : [];

  // Scoring explanation: uncapped vs capped at 100
  const components = report?.urgency?.components || null;
  const terms = parseBreakdownTerms(
    report?.urgencyBreakdown || report?.urgency?.breakdown,
    components
  );
  const uncappedScore = components
    ? Number(components.base || 0) +
      Number(components.cluster || 0) +
      Number(components.daysOpen || 0) +
      Number(components.rainBonus || 0)
    : terms.reduce((sum, t) => sum + Number(t.value || 0), 0);
  const cappedScore = Math.min(
    100,
    Math.max(0, Number(report?.urgencyScore ?? report?.urgency?.score ?? uncappedScore))
  );
  const meta = getUrgencyMeta(cappedScore);

  const coords = report?.location?.coordinates;
  const hasCoords =
    Array.isArray(coords) &&
    coords.length === 2 &&
    Number.isFinite(coords[0]) &&
    Number.isFinite(coords[1]);
  const [lng, lat] = hasCoords ? coords : [null, null];

  // Verification status: only Verified when an authority/admin status entry exists
  const verificationEntry = [...history]
    .reverse()
    .find((h) => ['Verified', 'Scheduled', 'Fixed'].includes(h.status));
  const isAuthorityVerified =
    ['Verified', 'Scheduled', 'Fixed'].includes(report?.status) &&
    (verificationEntry ? verificationEntry.changedBy?.role !== 'citizen' : true);
  const verifierName =
    verificationEntry?.changedBy?.name ||
    verificationEntry?.changedBy?.email ||
    (isAuthorityVerified ? 'Authorized Municipal Authority' : null);

  const handleStatusSave = async (e) => {
    e.preventDefault();
    setUpdating(true);
    setUpdateError('');
    try {
      const res = await updateReportStatus(report.reportId, nextStatus, statusNote);
      setReport(res.report);
      setStatusNote('');
      await load();
      onUpdated?.(res.report);
    } catch (err) {
      setUpdateError(err.message || 'Status update failed');
    } finally {
      setUpdating(false);
    }
  };

  const handleVerifyRepair = async (e) => {
    e.preventDefault();
    if (!afterFile) {
      setVerifyError('Select an after-repair photo first.');
      return;
    }
    setVerifying(true);
    setVerifyError('');
    try {
      const fd = new FormData();
      fd.append('file', afterFile);
      fd.append('markFixed', String(markFixed));
      fd.append('notes', repairNotes.trim());
      const res = await verifyRepair(report.reportId, fd);
      setReport(res.report);
      setAfterFile(null);
      setRepairNotes('');
      await load();
      onUpdated?.(res.report);
    } catch (err) {
      setVerifyError(err.message || 'Repair verification failed');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
        className="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-border bg-panel text-ink shadow-2xl sm:max-w-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-panel/95 px-4 py-3.5 backdrop-blur sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Hazard Detail
            </p>
            <h2
              id="detail-modal-title"
              className="break-all text-base font-extrabold leading-tight text-ink"
            >
              {report?.reportId || reportId}
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 rounded-lg p-1.5 text-muted hover:bg-surface hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-5">
          {loading && (
            <div className="space-y-3 py-4">
              <div className="h-48 w-full animate-pulse rounded-xl bg-surface" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-surface" />
              <div className="h-24 w-full animate-pulse rounded-xl bg-surface" />
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 p-4 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-100"
            >
              <p className="font-bold">Could not load hazard details</p>
              <p className="mt-1 break-words">{error}</p>
              <button
                type="button"
                onClick={load}
                className="mt-3 rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700"
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !error && report && (
            <div className="space-y-4">
              {/* 1. IMAGE PREVIEW with loading, error, and clean empty fallback */}
              <div className="relative overflow-hidden rounded-xl border border-border bg-surface">
                {report.imageUrl && !imgError ? (
                  <>
                    {imgLoading && (
                      <div className="flex h-52 w-full items-center justify-center bg-surface text-xs text-muted">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
                        Loading road photo...
                      </div>
                    )}
                    <img
                      src={(() => {
                        const rawUrl = getMediaUrl(report.imageUrl);
                        if (!rawUrl || rawUrl.startsWith('data:')) return rawUrl;
                        const version = report.updatedAt || report.createdAt;
                        if (!version) return rawUrl;
                        return `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}v=${encodeURIComponent(version)}`;
                      })()}
                      alt={`${detection?.defectType || 'Road damage'} at ${
                        report.area || 'reported location'
                      }`}
                      onLoad={() => setImgLoading(false)}
                      onError={() => {
                        setImgLoading(false);
                        setImgError(true);
                      }}
                      className={`${
                        imgLoading ? 'sr-only' : 'block'
                      } max-h-64 w-full bg-slate-900 object-contain`}
                    />
                  </>
                ) : (
                  <div className="flex h-44 flex-col items-center justify-center gap-1.5 px-4 text-center text-muted">
                    <ImageOff className="h-7 w-7 opacity-75" />
                    <p className="text-xs font-semibold text-ink">
                      {imgError ? 'Road photo could not be loaded' : 'No road photo attached'}
                    </p>
                    <p className="text-[11px] text-muted">
                      Original uploaded media is missing or unavailable.
                    </p>
                  </div>
                )}
              </div>

              {/* 5 & 6. Badges: Urgency, Severity, Verification Status, Simulated vs Real Engine */}
              <div className="flex flex-wrap items-center gap-2">
                <UrgencyBadge score={cappedScore} size="lg" />
                {detection?.severity && (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${severityBadgeClass(
                      detection.severity
                    )}`}
                  >
                    {detection.severity} Severity
                  </span>
                )}
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(
                    report.status
                  )}`}
                >
                  {report.status || 'Reported'}
                </span>
                <EngineBadge
                  engine={detection?.engine}
                  modelVersion={detection?.modelVersion}
                />
              </div>

              {/* Verification Status Card */}
              <div
                className={`rounded-xl border p-3 text-xs ${
                  isAuthorityVerified
                    ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100'
                    : 'border-amber-300 bg-amber-50/70 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    <ShieldCheck className="h-4 w-4" />
                    {isAuthorityVerified ? 'Authority Verified' : 'Pending Verification'}
                  </span>
                  {isAuthorityVerified && verificationEntry?.timestamp && (
                    <span className="text-[11px] opacity-85">
                      {formatTimestamp(verificationEntry.timestamp)}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px]">
                  {isAuthorityVerified
                    ? `Verified by ${verifierName}.`
                    : 'Awaiting review and confirmation from an authorized municipal authority.'}
                </p>
              </div>

              {/* Simulated Demo Disclaimer when not real YOLO */}
              {isSimulated && (
                <div className="rounded-xl border border-indigo-300 bg-indigo-50/70 px-3 py-2 text-[11px] text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-100">
                  <strong>Demo / Simulated Mode:</strong> Classification and probabilities below come
                  from the deterministic SHA-256 demo simulator, not a trained YOLO model detection.
                </div>
              )}

              {/* 3. AI CONFIDENCE (kept strictly separate from Severity / Urgency Score) */}
              <div className="rounded-xl border border-border bg-surface p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                      {isSimulated ? 'Simulated Defect Class' : 'AI Detected Defect'}
                    </p>
                    <h3 className="break-words text-base font-extrabold text-ink">
                      {detection?.defectType || 'Detection unavailable'}
                    </h3>
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] font-semibold uppercase text-muted">
                      Model Confidence
                    </span>
                    <span className="text-sm font-extrabold text-ink">
                      {confidencePct !== null ? `${confidencePct}%` : 'N/A'}
                    </span>
                  </div>
                </div>

                {confidencePct !== null && (
                  <div
                    className="mt-2 h-2 w-full overflow-hidden rounded-full bg-border"
                    aria-label={`Model confidence ${confidencePct}%`}
                  >
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, confidencePct))}%` }}
                    />
                  </div>
                )}

                {report.description && (
                  <p className="mt-2 break-words text-xs text-muted">{report.description}</p>
                )}
              </div>

              {/* 2. SEVERITY / LIVING URGENCY SCORE EXPLANATION (uncapped vs capped at 100) */}
              <div className="rounded-xl border border-blue-300 bg-blue-50/70 p-4 dark:border-blue-800 dark:bg-blue-950/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-blue-800 dark:text-blue-200">
                    <Sparkles className="h-4 w-4 shrink-0" /> Severity &amp; Urgency Score
                  </span>
                  <span className="text-xs font-extrabold text-ink">
                    Final: {cappedScore} / 100 ({meta.band})
                  </span>
                </div>

                <div
                  className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/80 dark:bg-slate-900"
                  aria-label={`Urgency score bar: ${cappedScore} out of 100`}
                >
                  <div
                    className={`h-full rounded-full transition-all ${meta.barClass}`}
                    style={{ width: `${cappedScore}%` }}
                  />
                </div>

                <div className="mt-2.5 rounded-lg bg-panel/90 px-3 py-2 text-xs">
                  <p className="font-mono text-[11px] font-semibold text-ink break-words">
                    {terms.map((t, idx) => `${idx === 0 ? '' : ' + '}${t.value}`).join('')} ={' '}
                    {uncappedScore} (uncapped)
                    {uncappedScore > 100 ? ` → capped at 100 max` : ''}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {uncappedScore > 100
                      ? `Uncapped calculated total is ${uncappedScore}; Living Urgency Score is capped at 100.`
                      : `Final calculated Living Urgency Score is ${cappedScore} out of 100.`}
                  </p>
                </div>

                <ul className="mt-2.5 grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                  {terms.map((t, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between gap-2 rounded-lg bg-panel px-2.5 py-1.5 shadow-sm"
                    >
                      <span className="min-w-0 break-words text-muted">{t.label}</span>
                      <span className="shrink-0 font-mono font-bold text-ink">
                        {t.prefix}
                        {t.value}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 4. CLASS BREAKDOWN (actual stored probabilities only) */}
              <div className="rounded-xl border border-border bg-surface p-3.5">
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
                  Class Probability Breakdown
                </h4>
                {breakdownEntries.length > 0 ? (
                  <div className="space-y-2">
                    {breakdownEntries.map(([cls, prob]) => {
                      const pct = Math.min(100, Math.max(0, Number(prob) * 100));
                      return (
                        <div key={cls} className="text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="min-w-0 break-words text-ink">{cls}</span>
                            <span className="shrink-0 font-mono font-semibold text-muted">
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-border">
                            <div
                              className="h-full rounded-full bg-slate-600 transition-all dark:bg-slate-400"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-muted">No class probability breakdown recorded.</p>
                )}
              </div>

              {/* 7 & 8. Metadata: responsive, visible coordinates & graceful missing handling */}
              <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 rounded-xl border border-border p-3.5 text-xs sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-muted">Area / Location</dt>
                  <dd className="flex items-center gap-1 break-words font-semibold text-ink">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-muted" />
                    <span>{report.area || 'Unspecified'}</span>
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted">Coordinates (Lat, Lng)</dt>
                  <dd className="break-all font-mono text-ink">
                    {hasCoords ? formatCoords(lat, lng) : 'Coordinates unavailable'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted">Traffic Flow</dt>
                  <dd className="font-semibold text-ink">{report.trafficFlow || 'Unspecified'}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-muted">Merged Reports</dt>
                  <dd className="flex items-center gap-1 font-semibold text-ink">
                    <Layers className="h-3.5 w-3.5 shrink-0 text-muted" />
                    <span>
                      {report.reportCount ?? 1}{' '}
                      {(report.reportCount ?? 1) === 1 ? 'report' : 'reports'}
                    </span>
                  </dd>
                </div>
                <div className="min-w-0 sm:col-span-2">
                  <dt className="text-muted">Submitted</dt>
                  <dd className="flex items-center gap-1 text-ink">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-muted" />
                    <span>{formatTimestamp(report.createdAt)}</span>
                  </dd>
                </div>
              </dl>

              {/* StatusHistory Timeline */}
              {history.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
                    Status Timeline
                  </h4>
                  <ol className="space-y-2 border-l-2 border-border pl-3 text-xs">
                    {history.map((h, i) => (
                      <li key={h._id || i} className="min-w-0 break-words">
                        <span className="font-bold text-ink">{h.status}</span>
                        {h.changedBy?.name && (
                          <span className="ml-1.5 text-muted">by {h.changedBy.name}</span>
                        )}
                        <span className="ml-2 text-muted">{formatTimestamp(h.timestamp)}</span>
                        {h.note && <p className="text-muted">{h.note}</p>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Authority controls */}
              {user?.role === 'authority' && (
                <div className="space-y-3 border-t border-border pt-3">
                  <form
                    onSubmit={handleStatusSave}
                    className="rounded-xl border border-border bg-surface p-3.5"
                  >
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink">
                      <CheckCircle2 className="h-4 w-4 text-blue-600" /> Update Status (Authority)
                    </h4>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <select
                        aria-label="New hazard status"
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value)}
                        className="rounded-lg border border-border bg-panel px-2.5 py-1.5 text-xs text-ink"
                      >
                        {STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        placeholder="Optional crew note..."
                        className="min-w-0 flex-1 rounded-lg border border-border bg-panel px-2.5 py-1.5 text-xs text-ink"
                      />
                      <button
                        type="submit"
                        disabled={updating}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {updating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Save
                      </button>
                    </div>
                    {updateError && (
                      <p className="mt-2 flex items-center gap-1 text-xs text-red-600">
                        <AlertTriangle className="h-3.5 w-3.5" /> {updateError}
                      </p>
                    )}
                  </form>

                  <form
                    onSubmit={handleVerifyRepair}
                    className="space-y-2 rounded-xl border border-border bg-surface p-3.5 text-xs"
                  >
                    <h4 className="font-bold uppercase tracking-wide text-ink">
                      Verify Repair with After-Photo (SSIM)
                    </h4>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setAfterFile(e.target.files?.[0] || null)}
                      className="block w-full text-xs text-muted file:mr-2 file:rounded-lg file:border-0 file:bg-panel file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-ink"
                    />
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={repairNotes}
                        onChange={(e) => setRepairNotes(e.target.value)}
                        placeholder="Repair verification notes..."
                        className="min-w-0 flex-1 rounded-lg border border-border bg-panel px-2.5 py-1.5 text-xs text-ink"
                      />
                      <label className="inline-flex items-center gap-1.5 text-ink">
                        <input
                          type="checkbox"
                          checked={markFixed}
                          onChange={(e) => setMarkFixed(e.target.checked)}
                        />
                        Mark Fixed
                      </label>
                      <button
                        type="submit"
                        disabled={verifying || !afterFile}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {verifying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Verify SSIM
                      </button>
                    </div>
                    {verifyError && (
                      <p className="flex items-center gap-1 text-red-600">
                        <AlertTriangle className="h-3.5 w-3.5" /> {verifyError}
                      </p>
                    )}
                  </form>
                </div>
              )}

              {report.repairVerification?.verifiedAt && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-3 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
                  <p className="font-bold">
                    Repair Verified (SSIM {report.repairVerification.ssimScore}) ·{' '}
                    {report.repairVerification.repaired ? 'Surface Repaired' : 'Unconfirmed'}
                  </p>
                  {report.repairVerification.notes && (
                    <p className="mt-1 break-words">{report.repairVerification.notes}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
