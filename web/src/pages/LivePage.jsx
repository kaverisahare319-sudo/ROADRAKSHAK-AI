import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Camera,
  Film,
  Loader2,
  Play,
  RefreshCw,
  Square,
  Upload,
  VideoOff,
} from 'lucide-react';
import { detectVideo } from '../api/endpoints.js';
import DetectionOverlay from '../components/DetectionOverlay.jsx';
import EngineBadge from '../components/EngineBadge.jsx';
import { useCamera } from '../hooks/useCamera.js';
import { useLiveDetect } from '../hooks/useLiveDetect.js';
import { severityBadgeClass } from '../lib/urgencyColors.js';

export default function LivePage({ pushToast }) {
  const {
    videoRef,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    active: camActive,
    error: camError,
    start: startCam,
    stop: stopCam,
  } = useCamera();

  const [fps, setFps] = useState(1.5);
  const {
    running,
    paused503,
    error: aiError,
    lastResult,
    frameSize,
    metrics,
    start: startDetect,
    stop: stopDetect,
  } = useLiveDetect({
    videoRef,
    cameraId: selectedDeviceId || 'live-browser-cam',
    fps,
    onPaused503: (msg) =>
      pushToast?.({ tone: 'error', title: 'AI Service Unavailable (503)', message: msg }),
  });

  // Optional short video upload
  const [videoFile, setVideoFile] = useState(null);
  const [intervalSec, setIntervalSec] = useState(2);
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoError, setVideoError] = useState('');
  const [videoResult, setVideoResult] = useState(null);

  const handleStopAll = () => {
    stopDetect();
    stopCam();
  };

  const handleVideoAnalyze = async (e) => {
    e.preventDefault();
    if (!videoFile) return;
    if (videoFile.size > 50 * 1024 * 1024) {
      setVideoError('Video file exceeds 50 MB limit.');
      return;
    }
    setVideoBusy(true);
    setVideoError('');
    setVideoResult(null);
    try {
      const fd = new FormData();
      fd.append('file', videoFile);
      const res = await detectVideo(fd, intervalSec);
      setVideoResult(res);
    } catch (err) {
      setVideoError(err.message || 'Video analysis failed.');
    } finally {
      setVideoBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-panel p-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              {!camActive ? (
                <button
                  type="button"
                  onClick={() => startCam()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950"
                >
                  <Camera className="h-3.5 w-3.5" /> Start Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopAll}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-red-400"
                >
                  <VideoOff className="h-3.5 w-3.5" /> Stop Camera
                </button>
              )}

              {devices.length > 0 && (
                <select
                  aria-label="Camera device"
                  value={selectedDeviceId}
                  onChange={(e) => {
                    setSelectedDeviceId(e.target.value);
                    if (camActive) startCam(e.target.value);
                  }}
                  className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
                >
                  {devices.map((d, i) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Camera ${i + 1}`}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Sample rate FPS"
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
                className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink"
              >
                <option value={1}>1.0 fps</option>
                <option value={1.5}>1.5 fps</option>
                <option value={2}>2.0 fps</option>
              </select>
            </div>

            {!running ? (
              <button
                type="button"
                onClick={startDetect}
                disabled={!camActive}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Play className="h-3.5 w-3.5" /> Start Live Detection
              </button>
            ) : (
              <button
                type="button"
                onClick={stopDetect}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-red-700"
              >
                <Square className="h-3.5 w-3.5" /> Stop
              </button>
            )}
          </div>

          {camError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-100"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{camError}</span>
            </div>
          )}

          {(paused503 || aiError) && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-100"
            >
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {paused503 ? `Live scan paused (503): ${aiError}` : aiError}
              </span>
              {paused503 && camActive && (
                <button
                  type="button"
                  onClick={startDetect}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1 font-bold text-white hover:bg-red-700"
                >
                  <RefreshCw className="h-3 w-3" /> Retry Live Scan
                </button>
              )}
            </div>
          )}

          <div className="relative overflow-hidden rounded-xl border border-border bg-slate-950 shadow-sm">
            <video ref={videoRef} playsInline muted className="aspect-video w-full object-cover" />
            <DetectionOverlay
              detections={running ? lastResult?.detections || [] : []}
              sourceWidth={frameSize.width}
              sourceHeight={frameSize.height}
            />
            {!camActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 p-6 text-center text-slate-200">
                <Camera className="mb-2 h-8 w-8 text-slate-400" />
                <p className="text-sm font-bold">Live Dashcam / Road Scanner</p>
                <p className="mt-1 max-w-sm text-xs text-slate-400">
                  Streams 1–2 fps JPEG frames to <code>POST /api/detect/frame</code> and drops
                  frames while a request is pending so the UI stays smooth. Requires HTTPS or
                  localhost.
                </p>
              </div>
            )}
            {running && (
              <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white shadow">
                <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                LIVE · {metrics.actualFps || fps} FPS · {metrics.latencyMs} ms
              </div>
            )}
          </div>
        </div>

        {/* Telemetry sidebar */}
        <div className="space-y-3 rounded-xl border border-border bg-panel p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
              <Activity className="h-4 w-4 text-blue-600" /> Stream Telemetry
            </h2>
            {lastResult?.engine && (
              <EngineBadge engine={lastResult.engine} modelVersion={lastResult.modelVersion} />
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-surface p-2.5">
              <span className="block text-[11px] text-muted">Frames Sent</span>
              <span className="text-base font-extrabold text-ink">{metrics.sent}</span>
            </div>
            <div className="rounded-lg bg-surface p-2.5">
              <span className="block text-[11px] text-muted">Dropped (Pending)</span>
              <span className="text-base font-extrabold text-amber-600">
                {metrics.droppedPending}
              </span>
            </div>
            <div className="rounded-lg bg-surface p-2.5">
              <span className="block text-[11px] text-muted">Measured FPS</span>
              <span className="text-base font-extrabold text-ink">{metrics.actualFps || '—'}</span>
            </div>
            <div className="rounded-lg bg-surface p-2.5">
              <span className="block text-[11px] text-muted">Latency (RTT / AI)</span>
              <span className="text-base font-extrabold text-ink">
                {metrics.latencyMs ? `${metrics.latencyMs} ms` : '—'}
              </span>
            </div>
          </div>

          <div className="border-t border-border pt-3">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
              Current Frame Boxes
            </h3>
            {!lastResult ? (
              <p className="text-xs text-muted">Start live detection to inspect bounding boxes.</p>
            ) : lastResult.detections?.length ? (
              <ul className="space-y-1.5 text-xs">
                {lastResult.detections.map((d, i) => (
                  <li
                    key={i}
                    className="flex items-center justify-between rounded-lg border border-border bg-surface px-2.5 py-1.5"
                  >
                    <span className="font-bold text-ink">{d.class}</span>
                    <span className="font-mono text-muted">
                      {Math.round(Number(d.confidence) * 100)}% · {d.severity}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">No defects detected in latest frame.</p>
            )}
          </div>
        </div>
      </div>

      {/* Optional Short Video Upload */}
      <section className="rounded-xl border border-border bg-panel p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
              <Film className="h-4 w-4 text-blue-600" /> Dashcam Clip Analysis (Optional)
            </h2>
            <p className="text-xs text-muted">
              Upload a short MP4/WebM/AVI clip to sample frames via <code>POST /api/detect/video</code>.
            </p>
          </div>
        </div>

        <form onSubmit={handleVideoAnalyze} className="mt-3 flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-blue-400">
            <Upload className="h-3.5 w-3.5" />
            {videoFile ? videoFile.name : 'Choose Video (max 50 MB)'}
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/x-msvideo"
              onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>

          <select
            aria-label="Frame sampling interval"
            value={intervalSec}
            onChange={(e) => setIntervalSec(Number(e.target.value))}
            className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
          >
            <option value={1}>Every 1s</option>
            <option value={2}>Every 2s</option>
            <option value={5}>Every 5s</option>
          </select>

          <button
            type="submit"
            disabled={videoBusy || !videoFile}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {videoBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Analyze Video
          </button>
        </form>

        {videoError && (
          <p role="alert" className="mt-2 text-xs text-red-600">
            {videoError}
          </p>
        )}

        {videoResult && (
          <div className="mt-3 rounded-xl border border-border bg-surface p-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-extrabold text-ink">{videoResult.defectType}</span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${severityBadgeClass(
                  videoResult.severity
                )}`}
              >
                {videoResult.severity}
              </span>
              <EngineBadge engine={videoResult.engine} modelVersion={videoResult.modelVersion} />
              <span className="text-muted">
                {videoResult.framesAnalyzed} frames sampled · {videoResult.inferenceMs} ms
              </span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
