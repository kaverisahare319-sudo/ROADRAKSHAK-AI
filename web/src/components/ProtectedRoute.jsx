import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';

export default function ProtectedRoute({ children, requiredRole }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-muted">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" /> Checking session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-2xl border border-amber-300 bg-amber-50 p-6 text-center text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100">
        <ShieldAlert className="mx-auto mb-2 h-8 w-8 text-amber-600" />
        <h2 className="text-base font-bold">Authority Role Required</h2>
        <p className="mt-1 text-xs">
          You are signed in as <strong>{user.role}</strong>. Sign in with an{' '}
          <strong>authority</strong> account to access the Municipal Authority Dashboard.
        </p>
      </div>
    );
  }

  return children;
}
