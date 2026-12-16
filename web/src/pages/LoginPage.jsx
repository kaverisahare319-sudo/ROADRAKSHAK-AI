import React, { useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
  User,
  UserPlus,
} from 'lucide-react';
import { IS_MOCK_MODE } from '../api/client.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTheme } from '../hooks/useTheme.js';

export default function LoginPage() {
  const { user, loading: authLoading, login, register, sessionNotice } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || '/';

  const nameInputRef = useRef(null);

  const [tab, setTab] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('citizen');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');

  if (!authLoading && user) {
    return <Navigate to={from === '/login' ? '/' : from} replace />;
  }

  const switchToRegisterWithEmail = () => {
    setTab('register');
    setError('');
    setErrorCode('');
    setTimeout(() => nameInputRef.current?.focus(), 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrorCode('');
    try {
      const signedIn =
        tab === 'login'
          ? await login(email, password)
          : await register(name, email, password, role);

      const target =
        signedIn.role === 'authority' && (from === '/' || from === '/login')
          ? '/dashboard'
          : from === '/login'
          ? '/'
          : from;
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || (tab === 'login' ? 'Invalid email or password' : 'Registration failed'));
      setErrorCode(err?.code || '');
    } finally {
      setBusy(false);
    }
  };

  const quickLogin = async (demoEmail, demoPass, targetPath) => {
    setBusy(true);
    setError('');
    try {
      await login(demoEmail, demoPass);
      navigate(targetPath, { replace: true });
    } catch (err) {
      setError(err.message || 'Demo login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface text-ink">
      {IS_MOCK_MODE && (
        <div className="bg-amber-500 px-3 py-1 text-center text-xs font-bold text-slate-950">
          DEV MOCK MODE ENABLED (VITE_USE_MOCK=true)
        </div>
      )}

      <div className="flex items-center justify-end px-4 pt-4">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          className="rounded-lg border border-border bg-panel p-2 text-ink transition hover:border-blue-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-6">
        {/* Brand Header */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">RoadRakshak AI</h1>
          <p className="mt-1 text-xs text-muted">
            From Road Damage Detection to Intelligent Road Maintenance.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-6 shadow-lg">
          {/* Sign In / Sign Up Switcher */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError('');
                setErrorCode('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                tab === 'login' ? 'bg-panel text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" /> Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError('');
                setErrorCode('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                tab === 'register' ? 'bg-panel text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" /> Create Account
            </button>
          </div>

          <p className="mt-3 text-xs text-muted">
            {tab === 'login'
              ? 'Sign in with your account to access the hazard map, live scanner, and repair queue.'
              : 'Register a new citizen or municipal authority account to get started.'}
          </p>

          {sessionNotice && (
            <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100">
              {sessionNotice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            {tab === 'register' && (
              <div>
                <label htmlFor="auth-name" className="mb-1 block text-xs font-semibold text-ink">
                  Full Name
                </label>
                <input
                  ref={nameInputRef}
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Priya Kulkarni"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold text-ink">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@roadrakshak.in"
                className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1 block text-xs font-semibold text-ink">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={tab === 'register' ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tab === 'register' ? 'Minimum 6 characters' : '••••••••'}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 pr-10 text-sm text-ink focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-2 flex items-center px-1 text-muted hover:text-ink"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {tab === 'register' && (
                <p className="mt-1 text-[11px] text-muted">Minimum 6 characters.</p>
              )}
            </div>

            {tab === 'register' && (
              <div>
                <label htmlFor="auth-role" className="mb-1 block text-xs font-semibold text-ink">
                  Account Role
                </label>
                <select
                  id="auth-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  <option value="citizen">Citizen Reporter</option>
                  <option value="authority">Municipal Authority</option>
                </select>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
              >
                <p className="font-semibold">{error}</p>
                {tab === 'login' && errorCode === 'ACCOUNT_NOT_FOUND' && (
                  <button
                    type="button"
                    onClick={switchToRegisterWithEmail}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-blue-700"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Create Account for {email || 'this email'} &rarr;
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : tab === 'login' ? (
                <LogIn className="h-4 w-4" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              {tab === 'login' ? 'Sign In & Open App' : 'Register & Open App'}
            </button>
          </form>

          {/* Demo Credentials Hint */}
          <div className="mt-5 border-t border-border pt-4">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted">
              Quick Demo Access (seeded accounts)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => quickLogin('citizen@roadrakshak.in', 'Citizen@123', '/')}
                className="rounded-xl border border-border bg-surface p-2.5 text-left text-xs transition hover:border-blue-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <span className="flex items-center gap-1 font-bold text-ink">
                  <User className="h-3.5 w-3.5 text-blue-600" /> Citizen Demo
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-muted">
                  citizen@roadrakshak.in
                </span>
                <span className="block font-mono text-[10px] text-muted">Pass: Citizen@123</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => quickLogin('authority@roadrakshak.in', 'Authority@123', '/dashboard')}
                className="rounded-xl border border-blue-300 bg-blue-50/70 p-2.5 text-left text-xs transition hover:border-blue-500 dark:border-blue-800 dark:bg-blue-950/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <span className="flex items-center gap-1 font-bold text-blue-900 dark:text-blue-200">
                  <ShieldCheck className="h-3.5 w-3.5" /> Authority Demo
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-blue-700 dark:text-blue-300">
                  authority@roadrakshak.in
                </span>
                <span className="block font-mono text-[10px] text-blue-700 dark:text-blue-300">
                  Pass: Authority@123
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
