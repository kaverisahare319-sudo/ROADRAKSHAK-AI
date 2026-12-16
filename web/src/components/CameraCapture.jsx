import React from 'react';
import { AlertTriangle, Camera, Video, VideoOff } from 'lucide-react';
import { useCamera } from '../hooks/useCamera.js';

export default function CameraCapture({ onCapture }) {
  const {
    videoRef,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    active,
    error,
    start,
    stop,
    captureBlob,
  } = useCamera();

  const handleCapture = async () => {
    try {
      const { blob } = await captureBlob(0.9);
      const file = new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
      onCapture?.(file);
    } catch {
      // handled visually if stream not ready
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-border bg-slate-950 p-2.5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {!active ? (
            <button
              type="button"
              onClick={() => start()}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <Video className="h-3.5 w-3.5" /> Start Camera
            </button>
          ) : (
            <button
              type="button"
              onClick={stop}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <VideoOff className="h-3.5 w-3.5" /> Stop
            </button>
          )}
        </div>

        {devices.length > 0 && (
          <select
            aria-label="Select camera device"
            value={selectedDeviceId}
            onChange={(e) => {
              setSelectedDeviceId(e.target.value);
              if (active) start(e.target.value);
            }}
            className="max-w-[170px] rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
          >
            {devices.map((d, i) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || `Camera ${i + 1}`}
              </option>
            ))}
          </select>
        )}
      </div>

      <video
        ref={videoRef}
        playsInline
        muted
        className="h-40 w-full rounded-lg bg-slate-900 object-cover"
      />

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-800 bg-red-950/80 p-2 text-xs text-red-200"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        onClick={handleCapture}
        disabled={!active}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
      >
        <Camera className="h-3.5 w-3.5" /> Capture Frame
      </button>
    </div>
  );
}
