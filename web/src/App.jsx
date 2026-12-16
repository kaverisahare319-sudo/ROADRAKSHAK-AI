import React, { Suspense, lazy, useCallback, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Toast from './components/Toast.jsx';
import { AuthProvider, useAuth } from './hooks/useAuth.jsx';
import { useSSE } from './hooks/useSSE.js';
import LoginPage from './pages/LoginPage.jsx';
import MapPage from './pages/MapPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';

const LivePage = lazy(() => import('./pages/LivePage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));

function AppRoutes() {
  const { user } = useAuth();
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

  const { connected, alerts } = useSSE({ enabled: Boolean(user), onEvent: handleSseEvent });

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
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            element={
              <ProtectedRoute>
                <Layout sseConnected={connected} />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<MapPage pushToast={pushToast} />} />
            <Route path="/live" element={<LivePage pushToast={pushToast} />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute requiredRole="authority">
                  <DashboardPage
                    sseConnected={connected}
                    sseAlerts={alerts}
                    pushToast={pushToast}
                  />
                </ProtectedRoute>
              }
            />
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
    <AuthProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
