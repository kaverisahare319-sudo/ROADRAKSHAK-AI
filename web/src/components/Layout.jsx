import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Camera,
  CheckCheck,
  LogIn,
  LogOut,
  Map as MapIcon,
  Moon,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { getStoredToken, IS_MOCK_MODE } from '../api/client.js';
import { fetchNotifications, markNotificationRead } from '../api/endpoints.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTheme } from '../hooks/useTheme.js';
import { formatTimestamp } from '../lib/formatters.js';

export default function Layout({ sseConnected }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifLoading, setNotifLoading] = useState(false);
  const popoverRef = useRef(null);

  const loadNotifications = useCallback(async () => {
    if (!user || !getStoredToken()) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    setNotifLoading(true);
    try {
      const res = await fetchNotifications(false);
      setNotifications(res.data || []);
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // keep existing UI state on transient failure
    } finally {
      setNotifLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!notifOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    const onClickOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [notifOpen]);

  const handleMarkRead = async (id) => {
    try {
      await markNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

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
            <NavLink to="/" end className={navLinkClass}>
              <MapIcon className="h-3.5 w-3.5" /> Map &amp; Queue
            </NavLink>
            <NavLink to="/live" className={navLinkClass}>
              <Camera className="h-3.5 w-3.5" /> Live Mode
            </NavLink>
            {user?.role === 'authority' && (
              <NavLink to="/dashboard" className={navLinkClass}>
                <BarChart3 className="h-3.5 w-3.5" /> Dashboard
                {sseConnected && (
                  <span
                    className="h-2 w-2 rounded-full bg-emerald-500"
                    title="SSE live stream connected"
                  />
                )}
              </NavLink>
            )}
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

            {user && (
              <div className="relative" ref={popoverRef}>
                <button
                  type="button"
                  onClick={() => {
                    const next = !notifOpen;
                    setNotifOpen(next);
                    if (next) loadNotifications();
                  }}
                  aria-label={`Notifications (${unreadCount} unread)`}
                  aria-expanded={notifOpen}
                  className="relative rounded-lg border border-border bg-surface p-2 text-ink transition hover:border-blue-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div
                    role="dialog"
                    aria-label="Citizen notifications"
                    className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-border bg-panel p-3 shadow-2xl"
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-border pb-2 text-xs">
                      <span className="font-bold text-ink">Your Notifications</span>
                      <span className="text-muted">{unreadCount} unread</span>
                    </div>

                    {notifLoading ? (
                      <p className="py-4 text-center text-xs text-muted">Loading...</p>
                    ) : notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-muted">
                        No status notifications yet.
                      </p>
                    ) : (
                      <ul className="max-h-64 space-y-1.5 overflow-y-auto text-xs">
                        {notifications.map((n) => (
                          <li
                            key={n._id}
                            className={`rounded-lg border p-2.5 ${
                              n.read
                                ? 'border-border bg-surface text-muted'
                                : 'border-blue-300 bg-blue-50 text-slate-900 dark:border-blue-800 dark:bg-blue-950/50 dark:text-slate-100'
                            }`}
                          >
                            <p className="font-medium leading-snug">{n.message}</p>
                            <div className="mt-1 flex items-center justify-between text-[10px]">
                              <span className="opacity-75">{formatTimestamp(n.createdAt)}</span>
                              {!n.read && (
                                <button
                                  type="button"
                                  onClick={() => handleMarkRead(n._id)}
                                  className="inline-flex items-center gap-0.5 font-semibold text-blue-600 hover:underline dark:text-blue-400"
                                >
                                  <CheckCheck className="h-3 w-3" /> Mark read
                                </button>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}

            {user ? (
              <div className="flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs">
                <div className="hidden sm:block">
                  <span className="block font-bold leading-none text-ink">{user.name}</span>
                  <span className="text-[10px] font-semibold uppercase text-blue-600 dark:text-blue-400">
                    {user.role}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  aria-label="Sign out"
                  title="Sign out"
                  className="rounded p-1 text-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <NavLink
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <LogIn className="h-3.5 w-3.5" /> Sign In
              </NavLink>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1480px] flex-1 p-3 sm:p-5">
        <Outlet />
      </main>
    </div>
  );
}
