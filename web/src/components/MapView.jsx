import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  CloudRain,
  Crosshair,
  Filter,
  Flame,
  Loader2,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import {
  DEFECT_TYPES,
  getUrgencyMeta,
  NAGPUR_CENTER,
  SEVERITIES,
  STATUSES,
} from '../lib/urgencyColors.js';

export default function MapView({
  reports,
  hotspots = [],
  showHotspots = false,
  onToggleHotspots,
  loading,
  error,
  filters,
  onFiltersChange,
  rainOverride,
  rainBusy,
  onToggleRain,
  onSelectReport,
  onRetry,
  pinDropActive,
  pickedLocation,
  onMapPick,
  focusCoords,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersLayerRef = useRef(null);
  const heatmapLayerRef = useRef(null);
  const pickedMarkerRef = useRef(null);
  const pinDropRef = useRef(pinDropActive);
  const onMapPickRef = useRef(onMapPick);
  const onSelectReportRef = useRef(onSelectReport);

  useEffect(() => {
    pinDropRef.current = pinDropActive;
  }, [pinDropActive]);

  useEffect(() => {
    onMapPickRef.current = onMapPick;
  }, [onMapPick]);

  useEffect(() => {
    onSelectReportRef.current = onSelectReport;
  }, [onSelectReport]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: NAGPUR_CENTER,
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    heatmapLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', (e) => {
      if (pinDropRef.current && onMapPickRef.current) {
        onMapPickRef.current({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
          source: 'map-pin',
        });
      }
    });

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(containerRef.current);

    mapRef.current = map;
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getContainer().style.cursor = pinDropActive ? 'crosshair' : '';
  }, [pinDropActive]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusCoords) return;
    map.flyTo([focusCoords.lat, focusCoords.lng], 15, { duration: 0.7 });
  }, [focusCoords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (pickedMarkerRef.current) {
      pickedMarkerRef.current.remove();
      pickedMarkerRef.current = null;
    }
    if (pickedLocation?.lat != null && pickedLocation?.lng != null) {
      const isGps = pickedLocation.source === 'gps';
      const pinColor = isGps ? '#059669' : '#2563eb';
      const pinText = isGps ? 'ACTUAL GPS' : 'MANUAL PIN';
      const icon = L.divIcon({
        className: 'rr-pin-wrapper',
        html: `<div class="rr-pin-badge" style="background:${pinColor};">${pinText}</div>`,
        iconSize: [0, 0],
      });
      const marker = L.marker([pickedLocation.lat, pickedLocation.lng], {
        icon,
        draggable: true,
        zIndexOffset: 900,
      }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onMapPickRef.current?.({
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6)),
          source: 'map-pin',
        });
      });
      pickedMarkerRef.current = marker;
    }
  }, [pickedLocation]);

  // Tier 2 ~200 m hotspot heatmap circles
  useEffect(() => {
    const heatLayer = heatmapLayerRef.current;
    if (!heatLayer) return;
    heatLayer.clearLayers();
    if (!showHotspots || !hotspots?.length) return;

    hotspots.forEach((h) => {
      const lat = h.center?.lat;
      const lng = h.center?.lng;
      if (lat == null || lng == null) return;
      const intensity = Math.min(1, (h.totalSubmissions || 1) / 5);
      const color = h.maxUrgencyScore >= 75 ? '#dc2626' : '#d97706';

      L.circle([lat, lng], {
        radius: 140,
        stroke: false,
        fillColor: color,
        fillOpacity: 0.16 + intensity * 0.2,
      })
        .bindTooltip(
          `${h.areas?.join(', ') || h.cellId}: ${h.totalSubmissions} reports (${h.dominantDefectType})`,
          { direction: 'top' }
        )
        .addTo(heatLayer);

      L.circle([lat, lng], {
        radius: 65,
        stroke: true,
        color,
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.28 + intensity * 0.22,
      }).addTo(heatLayer);
    });
  }, [hotspots, showHotspots]);

  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    reports.forEach((r) => {
      const coords = r.location?.coordinates;
      if (!Array.isArray(coords) || coords.length !== 2) return;
      const [lng, lat] = coords;
      const score = r.urgencyScore ?? r.urgency?.score ?? 0;
      const meta = getUrgencyMeta(score);
      const isFixed = r.status === 'Fixed';
      const badgeColor = isFixed ? '#64748b' : meta.hex;
      const labelText = isFixed ? 'Fixed' : `${score} · ${meta.band}`;

      const icon = L.divIcon({
        className: 'rr-pin-wrapper',
        html: `<div class="rr-pin-badge" style="background:${badgeColor};">${labelText}</div>`,
        iconSize: [0, 0],
      });

      const marker = L.marker([lat, lng], {
        icon,
        zIndexOffset: isFixed ? 100 : score * 5,
      });

      marker.on('click', () => onSelectReportRef.current?.(r.reportId));
      marker.addTo(layer);
    });
  }, [reports]);

  const counts = useMemo(() => {
    const open = reports.filter((r) => r.status !== 'Fixed');
    const critical = open.filter((r) => (r.urgencyScore ?? r.urgency?.score ?? 0) >= 75);
    return { open: open.length, critical: critical.length };
  }, [reports]);

  return (
    <div className="flex h-full flex-col gap-2">
      {/* Rain Mode Banner */}
      {rainOverride && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-950 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-100"
        >
          <span className="inline-flex items-center gap-1.5">
            <CloudRain className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            Rain mode ON — +10 urgency escalation active across all open road hazards
          </span>
          <button
            type="button"
            onClick={onToggleRain}
            disabled={rainBusy}
            className="rounded-lg bg-sky-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-800"
          >
            Turn Off
          </button>
        </div>
      )}

      {/* Filter Bar & Live Counter */}
      <div className="rounded-xl border border-border bg-panel p-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-2 text-xs">
            <Filter className="h-3.5 w-3.5 text-muted" />
            <span className="font-bold text-ink">
              {counts.open} open hazards,{' '}
              <span className="text-red-600 dark:text-red-400">{counts.critical} critical</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleHotspots}
              aria-pressed={showHotspots}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                showHotspots
                  ? 'border-amber-600 bg-amber-600 text-white'
                  : 'border-border bg-surface text-ink hover:border-amber-400'
              }`}
            >
              <Flame className="h-3.5 w-3.5" /> 200 m Heatmap ({hotspots.length})
            </button>

            <button
              type="button"
              onClick={onToggleRain}
              disabled={rainBusy}
              aria-pressed={rainOverride}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                rainOverride
                  ? 'border-sky-600 bg-sky-600 text-white'
                  : 'border-border bg-surface text-ink hover:border-sky-400'
              }`}
            >
              {rainBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CloudRain className="h-3.5 w-3.5" />
              )}
              Rain Toggle: {rainOverride ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <select
            aria-label="Filter by status"
            value={filters.status}
            onChange={(e) => onFiltersChange({ ...filters, status: e.target.value })}
            className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-ink"
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by severity"
            value={filters.severity}
            onChange={(e) => onFiltersChange({ ...filters, severity: e.target.value })}
            className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-ink"
          >
            <option value="">All Severities</option>
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by defect type"
            value={filters.defectType}
            onChange={(e) => onFiltersChange({ ...filters, defectType: e.target.value })}
            className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-ink"
          >
            <option value="">All Defects</option>
            {DEFECT_TYPES.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by minimum urgency"
            value={filters.minUrgency}
            onChange={(e) => onFiltersChange({ ...filters, minUrgency: Number(e.target.value) })}
            className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-ink"
          >
            <option value={0}>Urgency: All (0+)</option>
            <option value={50}>Moderate+ (50+)</option>
            <option value={75}>Critical Only (75+)</option>
          </select>
        </div>
      </div>

      {/* Map Container */}
      <div
        className={`relative flex-1 overflow-hidden rounded-xl border bg-surface shadow-sm transition ${
          pinDropActive ? 'border-blue-600 ring-2 ring-blue-500/60' : 'border-border'
        }`}
      >
        <div ref={containerRef} className="h-full min-h-[360px] w-full" />

        {/* Legend */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-[500]">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2.5 rounded-lg border border-border bg-panel/95 px-2.5 py-1.5 text-[11px] font-semibold text-ink shadow-sm backdrop-blur">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
              &ge;75 Critical
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
              50–74 Moderate
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              &lt;50 Low
            </span>
            <span className="inline-flex items-center gap-1 text-muted">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
              Fixed
            </span>
          </div>
        </div>

        {pinDropActive && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-[500] -translate-x-1/2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-lg">
              <Crosshair className="h-3.5 w-3.5" />
              Click anywhere on map to place pin
            </div>
          </div>
        )}

        {/* Loading Skeleton Overlay */}
        {loading && (
          <div className="absolute inset-0 z-[600] flex items-center justify-center bg-panel/75 backdrop-blur-[1px]">
            <div className="w-64 space-y-2 rounded-xl border border-border bg-panel p-4 shadow-lg">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                Loading Nagpur hazards...
              </div>
              <div className="h-2.5 w-full animate-pulse rounded bg-surface" />
              <div className="h-2.5 w-3/4 animate-pulse rounded bg-surface" />
            </div>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && reports.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-[550] flex items-center justify-center p-4">
            <div className="pointer-events-auto rounded-xl border border-border bg-panel/95 px-5 py-4 text-center shadow-lg">
              <MapPin className="mx-auto mb-1.5 h-6 w-6 text-muted" />
              <p className="text-sm font-bold text-ink">No hazards match these filters</p>
              <p className="mt-0.5 text-xs text-muted">
                Clear filters or submit a new hazard report.
              </p>
            </div>
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div
            role="alert"
            className="absolute inset-x-3 top-3 z-[600] flex items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 shadow dark:border-red-800 dark:bg-red-950 dark:text-red-100"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 font-bold text-white hover:bg-red-700"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
