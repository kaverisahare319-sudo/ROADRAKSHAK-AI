import React, { useEffect, useRef } from 'react';

const SEVERITY_COLORS = {
  High: '#dc2626',
  Medium: '#d97706',
  Low: '#16a34a',
};

/**
 * Draws bounding boxes [x1, y1, x2, y2] scaled from source image/video coordinates
 * onto a synchronized canvas overlay.
 */
export default function DetectionOverlay({ detections = [], sourceWidth, sourceHeight }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const parent = canvas.parentElement;
    const displayW = parent?.clientWidth || sourceWidth || 320;
    const displayH = parent?.clientHeight || sourceHeight || 240;

    canvas.width = displayW;
    canvas.height = displayH;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, displayW, displayH);

    if (!detections.length || !sourceWidth || !sourceHeight) return;

    const scaleX = displayW / sourceWidth;
    const scaleY = displayH / sourceHeight;

    detections.forEach((det) => {
      const [x1, y1, x2, y2] = det.bbox || [0, 0, 0, 0];
      const rx = x1 * scaleX;
      const ry = y1 * scaleY;
      const rw = Math.max(6, (x2 - x1) * scaleX);
      const rh = Math.max(6, (y2 - y1) * scaleY);
      const color = SEVERITY_COLORS[det.severity] || '#2563eb';

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(rx, ry, rw, rh);

      const label = `${det.class} ${Math.round(Number(det.confidence || 0) * 100)}%`;
      ctx.font = 'bold 11px ui-sans-serif, system-ui, sans-serif';
      const tw = ctx.measureText(label).width;
      const ly = Math.max(17, ry);
      ctx.fillStyle = color;
      ctx.fillRect(rx, ly - 17, tw + 10, 17);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, rx + 5, ly - 5);
    });
  }, [detections, sourceWidth, sourceHeight]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
