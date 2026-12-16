import { useCallback, useEffect, useRef, useState } from 'react';
import { detectFrame } from '../api/endpoints.js';

export function useLiveDetect({ videoRef, cameraId = 'live-cam', fps = 1.5, onPaused503 }) {
  const timerRef = useRef(null);
  const canvasRef = useRef(null);
  const inFlightRef = useRef(false);
  const sessionIdRef = useRef(`live-${Date.now()}`);
  const lastSuccessAtRef = useRef(0);
  const onPausedRef = useRef(onPaused503);
  const sendTickRef = useRef(null);

  useEffect(() => {
    onPausedRef.current = onPaused503;
  }, [onPaused503]);

  const [running, setRunning] = useState(false);
  const [paused503, setPaused503] = useState(false);
  const [error, setError] = useState('');
  const [lastResult, setLastResult] = useState(null);
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const [metrics, setMetrics] = useState({
    sent: 0,
    droppedPending: 0,
    droppedStale: 0,
    actualFps: 0,
    latencyMs: 0,
  });

  const stop = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRunning(false);
  }, []);

  useEffect(() => {
    return () => stop();
  }, [stop]);

  const sendTick = useCallback(async () => {
    if (inFlightRef.current) {
      setMetrics((m) => ({ ...m, droppedPending: m.droppedPending + 1 }));
      return;
    }

    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    if (!canvasRef.current) canvasRef.current = document.createElement('canvas');
    const canvas = canvasRef.current;
    const w = video.videoWidth;
    const h = video.videoHeight;
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(video, 0, 0, w, h);

    inFlightRef.current = true;
    const t0 = performance.now();
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
      if (!blob) return;

      const fd = new FormData();
      fd.append('file', blob, 'live-frame.jpg');
      fd.append('cameraId', cameraId);
      fd.append('sessionId', sessionIdRef.current);
      fd.append('frameTimestamp', String(Date.now()));

      const res = await detectFrame(fd);
      const rtt = Math.round(performance.now() - t0);
      setError('');
      setPaused503(false);

      if (res.dropped) {
        setMetrics((m) => ({ ...m, droppedStale: m.droppedStale + 1 }));
        return;
      }

      const now = performance.now();
      const delta = lastSuccessAtRef.current ? (now - lastSuccessAtRef.current) / 1000 : 0;
      lastSuccessAtRef.current = now;
      const instFps = delta > 0 ? Number((1 / delta).toFixed(1)) : fps;

      setFrameSize({ width: w, height: h });
      setLastResult(res);
      setMetrics((m) => ({
        ...m,
        sent: m.sent + 1,
        actualFps: instFps,
        latencyMs: rtt,
      }));
    } catch (err) {
      setError(err.message || 'Live frame detection failed');
      if (err.status === 503 || err.status === 429) {
        setPaused503(true);
        stop();
        onPausedRef.current?.(err.message);
      }
    } finally {
      inFlightRef.current = false;
    }
  }, [cameraId, fps, stop, videoRef]);

  useEffect(() => {
    sendTickRef.current = sendTick;
  }, [sendTick]);

  const start = useCallback(() => {
    sessionIdRef.current = `live-${Date.now()}`;
    lastSuccessAtRef.current = 0;
    setError('');
    setPaused503(false);
    setRunning(true);
  }, []);

  useEffect(() => {
    if (!running) return;
    sendTickRef.current?.();
    timerRef.current = setInterval(() => {
      sendTickRef.current?.();
    }, Math.round(1000 / fps));
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [fps, running]);

  return {
    running,
    paused503,
    error,
    lastResult,
    frameSize,
    metrics,
    start,
    stop,
  };
}
