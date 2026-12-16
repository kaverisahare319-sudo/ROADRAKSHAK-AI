import React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Camera,
  Map as MapIcon,
  Moon,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { IS_MOCK_MODE } from '../api/client.js';
import { useTheme } from '../hooks/useTheme.js';

export default function Layout({ sseConnected }) {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const isDashboardActive = location.pathname === '/' || location.pathname === '/dashboard';

  const navLinkClass = ({ isActive }) =>
    `flex flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
      isActive
        ? 'bg-panel text-ink shadow-sm'
        : 'text-muted hover:text-ink'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-surface text-ink">
      {IS_MOCK_MODE && (
        <div className="bg-amber-500 px-3 py-1 text-center text-xs font-bold text-slate-950">
          DEV MOCK MODE ENABLED (VITE_USE_MOCK=true) — Displaying sample offline data
        </div>
      )}

      <header className="sticky top-0 z-[900] border-b border-border bg-panel/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          <NavLink
            to="/"
            className="flex items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-sm font-extrabold leading-tight text-ink sm:text-base">
                RoadRakshak AI
              </span>
              <span className="hidden text-[11px] text-muted sm:block">
                From Road Damage Detection to Intelligent Road Maintenance
              </span>
            </div>
          </NavLink>

          <nav
            aria-label="Primary navigation"
            className="order-3 flex w-full items-center gap-1 rounded-xl bg-surface p-1 sm:order-2 sm:w-auto"
          >
            <NavLink
              to="/"
              end
              className={({ isActive }) => navLinkClass({ isActive: isActive || isDashboardActive })}
            >
              <BarChart3 className="h-3.5 w-3.5" /> Dashboard
              {sseConnected && (
                <span
                  className="h-2 w-2 rounded-full bg-emerald-500"
                  title="SSE live stream connected"
                />
              )}
            </NavLink>
            <NavLink to="/map" className={navLinkClass}>
              <MapIcon className="h-3.5 w-3.5" /> Map &amp; Queue
            </NavLink>
            <NavLink to="/live" className={navLinkClass}>
              <Camera className="h-3.5 w-3.5" /> Live Mode
            </NavLink>
          </nav>

          <div className="order-2 flex items-center gap-1.5 sm:order-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="rounded-lg border border-border bg-surface p-2 text-ink transition hover:border-blue-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1480px] flex-1 p-3 sm:p-5">
        <Outlet />
      </main>
    </div>
  );
}
