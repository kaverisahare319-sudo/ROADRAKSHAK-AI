import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  GitMerge,
  Info,
  Loader2,
  Navigation,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { createReport, detectFrame } from '../api/endpoints.js';
import { TRAFFIC_FLOWS } from '../lib/urgencyColors.js';
import CameraCapture from './CameraCapture.jsx';
import ResultCard from './ResultCard.jsx';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export default function ReportPanel({
  pickedLocation,
  pinDropActive,
  onTogglePinDrop,
  onLocationChange,
  rainOverride,
  onReportSubmitted,
}) {
  const [sheetOpen, setSheetOpen] = useState(true);
  const [photoMode, setPhotoMode] = useState('upload');
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [source, setSource] = useState('upload');
  const [fileError, setFileError] = useState('');

  // Never pre-fill default map coordinates as the user's actual GPS location
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [area, setArea] = useState('');
  const [description, setDescription] = useState('');
  const [locationSource, setLocationSource] = useState('none'); // 'none' | 'gps' | 'map-pin' | 'manual'
  const [gpsState, setGpsState] = useState({ status: 'idle', message: '', accuracy: null });

  const isLocalhost =
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  const isHttpsOrLocalhost =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'https:' || isLocalhost || window.isSecureContext);

  const [trafficFlow, setTrafficFlow] = useState('High');

  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [analyzeError, setAnalyzeError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitResult, setSubmitResult] = useState(null);

  useEffect(() => {
    if (pickedLocation?.lat != null && pickedLocation?.lng != null) {
      setLat(String(pickedLocation.lat));
      setLng(String(pickedLocation.lng));
      if (pickedLocation.source === 'gps') {
        setLocationSource('gps');
      } else if (pickedLocation.source === 'map-pin') {
        setLocationSource('map-pin');
        setGpsState((prev) =>
          prev.status === 'granted' ? prev : { status: 'idle', message: '', accuracy: null }
        );
      }
    }
  }, [pickedLocation]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const acceptImageFile = (picked, srcType) => {
    setFileError('');
    if (!ALLOWED_TYPES.has(picked.type)) {
      setFileError(`Unsupported file type "${picked.type || 'unknown'}". Choose JPEG, PNG, or WebP.`);
      return;
    }
    if (picked.size > MAX_IMAGE_BYTES) {
      setFileError('Image exceeds 10 MB limit. Please choose a smaller photo.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
    setSource(srcType);
    setAnalysis(null);
    setAnalyzeError('');
    setSubmitResult(null);
  };

  const handleUseGps = () => {
    if (!isHttpsOrLocalhost) {
      setGpsState({
        status: 'insecure',
        message: `Geolocation is blocked on insecure origin (${window.location.protocol}//${window.location.hostname}). Open via HTTPS or http://localhost.`,
        accuracy: null,
      });
      return;
    }

    if (!navigator.geolocation) {
      setGpsState({
        status: 'unsupported',
        message: 'Your browser does not support the Geolocation API. Use Drop Pin or enter coordinates manually.',
        accuracy: null,
      });
      return;
    }

    setGpsState({
      status: 'requesting',
      message: 'Requesting location permission from your browser...',
      accuracy: null,
    });

    const onSuccess = (pos) => {
      const actualLat = Number(pos.coords.latitude.toFixed(6));
      const actualLng = Number(pos.coords.longitude.toFixed(6));
      const accuracy = Math.round(pos.coords.accuracy || 0);
      setLat(String(actualLat));
      setLng(String(actualLng));
      setLocationSource('gps');
      setGpsState({
        status: 'granted',
        message: `Actual GPS location captured (${actualLat}, ${actualLng}, ±${accuracy} m).`,
        accuracy,
      });
      onTogglePinDrop?.(false);
      onLocationChange?.({ lat: actualLat, lng: actualLng, source: 'gps' });
    };

    const handleGeoError = (err) => {
      if (err?.code === 1) {
        setGpsState({
          status: 'denied',
          message: 'Location permission was denied (PERMISSION_DENIED).',
          accuracy: null,
        });
      } else if (err?.code === 2) {
        setGpsState({
          status: 'unavailable',
          message: 'Device location is currently unavailable (POSITION_UNAVAILABLE). Check Windows Location Services or use Drop Pin / manual coordinates.',
          accuracy: null,
        });
      } else if (err?.code === 3) {
        setGpsState({
          status: 'timeout',
          message: 'Location request timed out (TIMEOUT) before a GPS/network fix arrived.',
          accuracy: null,
        });
      } else {
        setGpsState({
          status: 'unavailable',
          message: err?.message || 'Unable to retrieve GPS location.',
          accuracy: null,
        });
      }
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err?.code === 1) {
          handleGeoError(err);
          return;
        }
        // Retry once with network/Wi-Fi positioning if high-accuracy GPS failed or timed out
        navigator.geolocation.getCurrentPosition(onSuccess, handleGeoError, {
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 60000,
        });
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  const handleAnalyze = async () => {
    if (!file) {
      setAnalyzeError('Step 1 required: upload or capture a road photo first.');
      return;
    }
    setAnalyzing(true);
    setAnalyzeError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('cameraId', source === 'webcam-capture' ? 'webcam-report' : 'upload-preview');
      fd.append('sessionId', `report-preview-${Date.now()}`);
      fd.append('frameTimestamp', String(Date.now()));
      const res = await detectFrame(fd);
      setAnalysis(res);
    } catch (err) {
      setAnalyzeError(err.message || 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setSubmitError('Step 1 required: select or capture an image first.');
      return;
    }
    if (lat.trim() === '' || lng.trim() === '') {
      setSubmitError('Step 2 required: click Use GPS, Drop Pin on the map, or enter latitude & longitude.');
      return;
    }
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
      setSubmitError('Latitude must be between -90 and 90.');
      return;
    }
    if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
      setSubmitError('Longitude must be between -180 and 180.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    setSubmitResult(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('lat', String(latNum));
      fd.append('lng', String(lngNum));
      fd.append('trafficFlow', trafficFlow);
      fd.append('source', source);
      fd.append('area', area.trim() || 'Custom Location');
      fd.append('description', description.trim());
      if (typeof rainOverride === 'boolean') {
        fd.append('rainOverride', String(rainOverride));
      }

      const res = await createReport(fd);
      setSubmitResult(res);
      onReportSubmitted?.(res);
    } catch (err) {
      setSubmitError(err.message || 'Failed to submit hazard report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Report road hazard"
      className="rounded-t-2xl border border-border bg-panel shadow-xl lg:rounded-xl lg:shadow-sm"
    >
      <button
        type="button"
        onClick={() => setSheetOpen((v) => !v)}
        aria-expanded={sheetOpen}
        className="flex w-full items-center justify-between border-b border-border px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 lg:cursor-default"
      >
        <div>
          <h2 className="text-sm font-extrabold text-ink">Report Road Hazard</h2>
          <p className="text-[11px] text-muted">5-step geo-tagged AI triage</p>
        </div>
        <span className="rounded-lg bg-surface p-1 text-muted lg:hidden">
          {sheetOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </span>
      </button>

      <form
        onSubmit={handleSubmit}
        className={`${
          sheetOpen ? 'block' : 'hidden lg:block'
        } max-h-[68vh] space-y-4 overflow-y-auto p-4 lg:max-h-[calc(100vh-145px)]`}
      >
        {/* Step 1: Photo */}
        <div className="space-y-2">
          <p className="text-xs font-extrabold text-ink">1) Photo</p>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface p-1">
            <button
              type="button"
              onClick={() => setPhotoMode('upload')}
              className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-semibold transition ${
                photoMode === 'upload' ? 'bg-panel text-ink shadow-sm' : 'text-muted'
              }`}
            >
              <Upload className="h-3.5 w-3.5" /> Upload
            </button>
            <button
              type="button"
              onClick={() => setPhotoMode('camera')}
              className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-semibold transition ${
                photoMode === 'camera' ? 'bg-panel text-ink shadow-sm' : 'text-muted'
              }`}
            >
              <Camera className="h-3.5 w-3.5" /> Live Camera
            </button>
          </div>

          {photoMode === 'upload' ? (
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-surface px-3 py-3.5 text-center transition hover:border-blue-400">
              <Upload className="mb-1 h-4 w-4 text-muted" />
              <span className="text-xs font-semibold text-ink">
                {file ? file.name : 'Choose JPEG, PNG, or WebP (max 10 MB)'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const picked = e.target.files?.[0];
                  if (picked) acceptImageFile(picked, 'upload');
                }}
                className="hidden"
              />
            </label>
          ) : (
            <CameraCapture onCapture={(f) => acceptImageFile(f, 'webcam-capture')} />
          )}

          {fileError && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {fileError}
            </p>
          )}

          {previewUrl && !analysis && (
            <div className="overflow-hidden rounded-xl border border-border">
              <img src={previewUrl} alt="Selected road hazard" className="h-32 w-full object-cover" />
            </div>
          )}
        </div>

        {/* Step 2: Location */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <p className="text-xs font-extrabold text-ink">2) Location</p>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                locationSource === 'gps'
                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
                  : locationSource === 'map-pin'
                  ? 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200'
                  : locationSource === 'manual'
                  ? 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                  : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
              }`}
            >
              {locationSource === 'gps'
                ? `Actual GPS (±${gpsState.accuracy ?? 0} m)`
                : locationSource === 'map-pin'
                ? 'Manual Map Pin'
                : locationSource === 'manual'
                ? 'Manual Coords'
                : 'Not Set (Map default: Nagpur)'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleUseGps}
              disabled={gpsState.status === 'requesting'}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-border bg-surface py-1.5 text-xs font-semibold text-ink hover:border-blue-400 disabled:opacity-60"
            >
              {gpsState.status === 'requesting' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
              ) : (
                <Navigation className="h-3.5 w-3.5 text-blue-600" />
              )}
              {gpsState.status === 'requesting' ? 'Locating...' : 'Use GPS'}
            </button>
            <button
              type="button"
              onClick={() => onTogglePinDrop?.(!pinDropActive)}
              className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-semibold transition ${
                pinDropActive
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-border bg-surface text-ink hover:border-blue-400'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" /> {pinDropActive ? 'Click Map...' : 'Drop Pin'}
            </button>
          </div>

          {/* GPS Success State */}
          {gpsState.status === 'granted' && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-2.5 text-[11px] text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100"
            >
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>{gpsState.message}</span>
            </div>
          )}

          {/* GPS Error States (PERMISSION_DENIED, POSITION_UNAVAILABLE, TIMEOUT, insecure) */}
          {['denied', 'unavailable', 'timeout', 'insecure', 'unsupported'].includes(
            gpsState.status
          ) && (
            <div
              role="alert"
              className="space-y-1.5 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100"
            >
              <p className="font-bold">{gpsState.message}</p>

              {gpsState.status === 'denied' && (
                <div className="space-y-1 text-[10px] leading-relaxed">
                  <p className="font-semibold">How to enable location permission:</p>
                  <p>
                    1. In Chrome/Edge, click the <strong>site settings / tune icon</strong> left of
                    the address bar &rarr; set <strong>Location</strong> to <strong>Allow</strong>.
                  </p>
                  <p>
                    2. On Windows, open <strong>Settings &rarr; Privacy &amp; security &rarr; Location</strong>{' '}
                    and turn <strong>Location services</strong> ON.
                  </p>
                  <p>
                    You can also click <strong>Drop Pin</strong> above or enter coordinates manually.
                  </p>
                </div>
              )}

              {gpsState.status === 'timeout' && (
                <button
                  type="button"
                  onClick={handleUseGps}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-800"
                >
                  <RefreshCw className="h-3 w-3" /> Retry GPS
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <input
              aria-label="Latitude"
              type="number"
              step="any"
              value={lat}
              onChange={(e) => {
                const val = e.target.value;
                setLat(val);
                setLocationSource(val.trim() || lng.trim() ? 'manual' : 'none');
                const nLat = Number(val);
                const nLng = Number(lng);
                if (
                  val.trim() !== '' &&
                  lng.trim() !== '' &&
                  Number.isFinite(nLat) &&
                  Number.isFinite(nLng) &&
                  nLat >= -90 &&
                  nLat <= 90
                ) {
                  onLocationChange?.({ lat: nLat, lng: nLng, source: 'manual' });
                }
              }}
              placeholder="Latitude (e.g. 21.1458)"
              className="rounded-lg border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-ink"
            />
            <input
              aria-label="Longitude"
              type="number"
              step="any"
              value={lng}
              onChange={(e) => {
                const val = e.target.value;
                setLng(val);
                setLocationSource(lat.trim() || val.trim() ? 'manual' : 'none');
                const nLat = Number(lat);
                const nLng = Number(val);
                if (
                  lat.trim() !== '' &&
                  val.trim() !== '' &&
                  Number.isFinite(nLat) &&
                  Number.isFinite(nLng) &&
                  nLng >= -180 &&
                  nLng <= 180
                ) {
                  onLocationChange?.({ lat: nLat, lng: nLng, source: 'manual' });
                }
              }}
              placeholder="Longitude (e.g. 79.0882)"
              className="rounded-lg border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-ink"
            />
          </div>

          <input
            aria-label="Area or stretch name"
            type="text"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            placeholder="Area / street name (optional)"
            className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
          />

          <p className="flex items-start gap-1 text-[10px] text-muted">
            <Info className="mt-0.5 h-3 w-3 shrink-0" />
            {isHttpsOrLocalhost
              ? 'Secure origin detected (HTTPS/localhost): browser GPS and camera are supported.'
              : 'Insecure origin detected: browser GPS requires HTTPS or localhost.'}
          </p>
        </div>

        {/* Step 3: Traffic flow */}
        <div className="space-y-2">
          <p className="text-xs font-extrabold text-ink">3) Traffic flow</p>
          <div className="grid grid-cols-1 gap-1.5">
            {TRAFFIC_FLOWS.map((tf) => {
              const selected = trafficFlow === tf.value;
              return (
                <button
                  key={tf.value}
                  type="button"
                  onClick={() => setTrafficFlow(tf.value)}
                  aria-pressed={selected}
                  className={`rounded-xl border px-3 py-2 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    selected
                      ? 'border-blue-600 bg-blue-50/80 dark:border-blue-500 dark:bg-blue-950/50'
                      : 'border-border bg-surface hover:border-blue-300'
                  }`}
                >
                  <span className="block text-xs font-bold text-ink">{tf.label} Traffic</span>
                  <span className="block text-[11px] text-muted">{tf.hint}</span>
                </button>
              );
            })}
          </div>

          <input
            aria-label="Optional description"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional note (e.g. near school gate)"
            className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
          />
        </div>

        {/* Step 4: Analyze */}
        <div className="space-y-2">
          <p className="text-xs font-extrabold text-ink">4) Analyze</p>
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={analyzing || !file}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Analyzing Road Condition...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-amber-400 dark:text-amber-600" /> Analyze Road Condition
              </>
            )}
          </button>

          {analyzeError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-2.5 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-100"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{analyzeError}</span>
            </div>
          )}

          <ResultCard
            analysis={analysis}
            previewUrl={previewUrl}
            trafficFlow={trafficFlow}
            rainFlag={rainOverride}
          />
        </div>

        {/* Step 5: Submit */}
        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-xs font-extrabold text-ink">5) Submit</p>
          <button
            type="submit"
            disabled={submitting || !file}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Submitting...
              </>
            ) : (
              'Submit Hazard Report'
            )}
          </button>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-2.5 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-100"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {submitResult && (
            <div
              role="status"
              className={`rounded-xl border p-3 text-xs ${
                submitResult.merged
                  ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100'
              }`}
            >
              <div className="flex items-start gap-2">
                {submitResult.merged ? (
                  <GitMerge className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <div>
                  <p className="font-extrabold">
                    {submitResult.merged
                      ? `Merged into existing hazard (now ${submitResult.reportCount} reports)`
                      : `Report created (${submitResult.report?.reportId})`}
                  </p>
                  {submitResult.mergeNotice && (
                    <p className="mt-0.5 text-[11px] opacity-90">{submitResult.mergeNotice}</p>
                  )}
                  <p className="mt-1">
                    Urgency: <strong>{submitResult.urgencyScore}/100</strong>
                  </p>
                  <p className="mt-0.5 font-mono text-[10px]">{submitResult.urgencyBreakdown}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </form>
    </section>
  );
}
