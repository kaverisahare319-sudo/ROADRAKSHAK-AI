import React, { useCallback, useMemo, useRef, useState } from 'react';
import DetailModal from '../components/DetailModal.jsx';
import MapView from '../components/MapView.jsx';
import PriorityQueue from '../components/PriorityQueue.jsx';
import ReportPanel from '../components/ReportPanel.jsx';
import { useReports } from '../hooks/useReports.js';

export default function MapPage({ pushToast }) {
  const mapContainerRef = useRef(null);
  const [filters, setFilters] = useState({
    status: '',
    severity: '',
    defectType: '',
    minUrgency: 0,
  });
  const [queueArea, setQueueArea] = useState('');
  const [queueDefect, setQueueDefect] = useState('');

  const [showHotspots, setShowHotspots] = useState(false);
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [pinDropActive, setPinDropActive] = useState(false);
  const [pickedLocation, setPickedLocation] = useState(null);
  const [focusCoords, setFocusCoords] = useState(null);

  const {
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
  } = useReports({
    filters,
    queueFilters: { area: queueArea, defectType: queueDefect },
  });

  const displayReports = useMemo(() => {
    const queueById = new globalThis.Map(queueItems.map((q) => [q.reportId, q]));
    return reports.map((r) => {
      const q = queueById.get(r.reportId);
      return q
        ? {
            ...r,
            urgencyScore: q.urgencyScore,
            urgencyBreakdown: q.urgencyBreakdown,
            reportCount: q.reportCount,
          }
        : r;
    });
  }, [reports, queueItems]);

  const handleToggleRain = async () => {
    try {
      const next = await toggleRainMode();
      pushToast?.({
        tone: 'info',
        title: next ? 'Rain mode ON' : 'Rain mode OFF',
        message: next
          ? '+10 rain escalation applied to open hazards.'
          : 'Reverted to Open-Meteo forecast.',
      });
    } catch (err) {
      pushToast?.({ tone: 'error', title: 'Weather Toggle Failed', message: err.message });
    }
  };

  const handleTogglePinDrop = useCallback((nextVal) => {
    setPinDropActive(nextVal);
    if (nextVal) {
      mapContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  const handleMapPick = useCallback((coords) => {
    setPickedLocation({ ...coords, source: coords.source || 'map-pin' });
    setPinDropActive(false);
  }, []);

  const handleQueueSelect = (item) => {
    const coords = item.location?.coordinates;
    if (Array.isArray(coords) && coords.length === 2) {
      setFocusCoords({ lat: coords[1], lng: coords[0] });
    }
    setSelectedReportId(item.reportId);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Map (first on mobile, center on desktop) */}
      <div
        ref={mapContainerRef}
        className="order-1 h-[460px] lg:order-2 lg:col-span-6 lg:h-[calc(100vh-120px)]"
      >
        <MapView
          reports={displayReports}
          hotspots={hotspots}
          showHotspots={showHotspots}
          onToggleHotspots={() => setShowHotspots((v) => !v)}
          loading={reportsLoading}
          error={reportsError}
          filters={filters}
          onFiltersChange={setFilters}
          rainOverride={rainOverride}
          rainBusy={rainBusy}
          onToggleRain={handleToggleRain}
          onSelectReport={setSelectedReportId}
          onRetry={loadReports}
          pinDropActive={pinDropActive}
          pickedLocation={pickedLocation}
          onMapPick={handleMapPick}
          focusCoords={focusCoords}
        />
      </div>

      {/* Report Panel (bottom sheet on mobile, left side panel on desktop) */}
      <div className="order-2 lg:order-1 lg:col-span-3">
        <ReportPanel
          pickedLocation={pickedLocation}
          pinDropActive={pinDropActive}
          onTogglePinDrop={handleTogglePinDrop}
          onLocationChange={(coords) => {
            setPickedLocation({ ...coords, source: coords.source || 'manual' });
            setFocusCoords(coords);
          }}
          rainOverride={rainOverride}
          onReportSubmitted={(res) => {
            loadReports();
            loadQueue();
            const coords = res?.report?.location?.coordinates;
            if (Array.isArray(coords) && coords.length === 2) {
              setFocusCoords({ lat: coords[1], lng: coords[0] });
            }
            pushToast?.({
              tone: 'success',
              title: res.merged ? 'Hazard Merged' : 'Report Created',
              message: res.merged
                ? `Merged into ${res.report?.reportId} (now ${res.reportCount} reports)`
                : `Created ${res.report?.reportId} with urgency ${res.urgencyScore}/100`,
            });
          }}
        />
      </div>

      {/* Priority Queue */}
      <div className="order-3 lg:order-3 lg:col-span-3">
        <PriorityQueue
          items={queueItems}
          loading={queueLoading}
          error={queueError}
          areaFilter={queueArea}
          defectFilter={queueDefect}
          onAreaFilterChange={setQueueArea}
          onDefectFilterChange={setQueueDefect}
          onSelectItem={handleQueueSelect}
          onRetry={() => loadQueue()}
        />
      </div>

      <DetailModal
        reportId={selectedReportId}
        onClose={() => setSelectedReportId(null)}
        onUpdated={() => {
          loadReports();
          loadQueue();
        }}
      />
    </div>
  );
}
