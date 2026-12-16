import React, { Suspense, lazy, useCallback, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import Layout from './components/Layout.jsx';
import Toast from './components/Toast.jsx';
import { useSSE } from './hooks/useSSE.js';
import DashboardPage from './pages/DashboardPage.jsx';

const MapPage = lazy(() => import('./pages/MapPage.jsx'));
const LivePage = lazy(() => import('./pages/LivePage.jsx'));

function AppRoutes() {
  const [toasts, setToasts] = useState([]);

  const pushToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ id, ...toast }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleSseEvent = useCallback(
    (entry) => {
      if (entry.event === 'high-urgency' || entry.event === 'cluster-growth' || entry.event === 'aging-escalation') {
        pushToast({
          tone: entry.event === 'high-urgency' ? 'error' : 'info',
          title: entry.event.replace('-', ' ').toUpperCase(),
          message:
            entry.message ||
            `${entry.reportId} · Score ${entry.urgencyScore ?? '—'} (${entry.area || 'Nagpur'})`,
        });
      }
    },
    [pushToast]
  );

  const { connected, alerts } = useSSE({ enabled: true, onEvent: handleSseEvent });

  return (
    <>
      <Suspense
        fallback={
          <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-muted">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" /> Loading view...
          </div>
        }
      >
        <Routes>
          <Route element={<Layout sseConnected={connected} />}>
            <Route
              path="/"
              element={
                <DashboardPage
                  sseConnected={connected}
                  sseAlerts={alerts}
                  pushToast={pushToast}
                />
              }
            />
            <Route
              path="/dashboard"
              element={
                <DashboardPage
                  sseConnected={connected}
                  sseAlerts={alerts}
                  pushToast={pushToast}
                />
              }
            />
            <Route path="/map" element={<MapPage pushToast={pushToast} />} />
            <Route path="/live" element={<LivePage pushToast={pushToast} />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Toast toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppRoutes />
    </BrowserRouter>
  );
}
