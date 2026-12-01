// FraudLens — Unified Application Shell & Route Coordinator
// Connects all 8 views (Home, Overview, 3D Map, State Dossier, National Analytics,
// Data Explorer, Dataset Studio, Methodology/Specs) under the unified Neoconda + Video-2 UI.

import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  AlertTriangle,
  RefreshCw,
  Command,
  ChevronRight,
} from 'lucide-react';
import {
  clearApiCache,
  fetchJurisdictionIntelligence,
  fetchMatrix,
  fetchOverview,
  fetchStateDetail,
  fetchStates,
  fetchTrends,
  fetchYears,
  runFraudDetection,
} from './lib/api';
import type {
  FraudDetectionResponse,
  JurisdictionIntelligenceRow,
  MatrixRow,
  OverviewResponse,
  StateRow,
  TrendPoint,
} from './lib/types';
import { Sidebar, type AppRoute } from './components/Sidebar';
import { HomeLanding } from './components/HomeLanding';
import { Overview } from './components/Overview';
import { StateIntelligence } from './components/StateIntelligence';
import { NationalAnalytics } from './components/NationalAnalytics';
import { DataExplorer } from './components/DataExplorer';
import { FraudDetection } from './components/FraudDetection';
import { SparkSqlExplorer } from './components/SparkSqlExplorer';
import { Methodology } from './components/Methodology';
import { Skeleton } from './components/ui';
import { LazyIndiaMap3D as IndiaMap3D } from './map/lazy';
import type { CityMarker } from './map/MapScene';
import { CODE_TO_STATE, STATE_TO_CODE } from './lib/geo';
import { CommandPalette } from './components/CommandPalette';
import { MotionPreferenceProvider, useMotionReduced } from './motion-preferences';
import { motionTokens } from './motion-tokens';
import { FraudLensMark } from './components/IndiaPrismMark';

const DatasetStudio = lazy(() =>
  import('./studio/DatasetStudio').then((module) => ({ default: module.DatasetStudio })),
);
const Analytics3D = lazy(() =>
  import('./components/Analytics3D').then((module) => ({ default: module.Analytics3D })),
);

function MapFallback() {
  return (
    <div className="map-full">
      <div className="map3d-loading">
        <div className="map-loader-spinner" />
        <span className="map-loader-text">Initializing 3D geospatial engine…</span>
      </div>
    </div>
  );
}

class ErrorBoundary extends Component<
  { children: ReactNode; label: string },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="section-container">
          <div className="error-callout">
            <AlertTriangle size={18} className="error-icon" />
            <div className="error-content">
              <strong>{this.props.label} failed to render</strong>
              <p>{this.state.error.message}</p>
            </div>
            <button
              type="button"
              className="primary-btn ghost-btn"
              onClick={() => this.setState({ error: null })}
            >
              <RefreshCw size={14} /> Retry Component
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function parsePathname(pathname: string): { route: AppRoute; stateArg?: string } {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (p === '' || p === '/') return { route: 'home' };
  if (p === '/app' || p === '/app/overview') return { route: 'overview' };
  if (p === '/app/map') return { route: 'map' };
  if (p.startsWith('/app/state')) {
    const parts = p.split('/');
    return { route: 'state', stateArg: parts[3] ? decodeURIComponent(parts[3]) : undefined };
  }
  if (p === '/app/analytics') return { route: 'analytics' };
  if (p === '/app/3d-analytics' || p === '/app/analytics3d') return { route: 'analytics3d' };
  if (p === '/app/data' || p === '/app/explorer') return { route: 'explorer' };
  if (p === '/app/studio') return { route: 'studio' };
  if (p === '/app/fraud') return { route: 'fraud' };
  if (p === '/app/sql') return { route: 'sql' };
  if (p === '/app/method' || p === '/app/methodology') return { route: 'methodology' };
  return { route: 'home' };
}

export default function App() {
  const [currentRoute, setCurrentRoute] = useState<AppRoute>(() => {
    if (typeof window !== 'undefined') {
      return parsePathname(window.location.pathname).route;
    }
    return 'home';
  });

  const [year, setYear] = useState(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const y = parseInt(p.get('year') || '', 10);
      if (y >= 2020 && y <= 2024) return y;
    }
    return 2024;
  });

  const [years, setYears] = useState<number[]>([2020, 2021, 2022, 2023, 2024]);
  const [states, setStates] = useState<StateRow[]>([]);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [backendOnline, setBackendOnline] = useState(false);
  const [retryCountdown, setRetryCountdown] = useState<number | null>(null);
  const [fraudDatasetId, setFraudDatasetId] = useState<string>('transactions.csv');
  const loadSeqRef = useRef(0);

  const [selected, setSelected] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const { stateArg } = parsePathname(window.location.pathname);
      if (stateArg) return CODE_TO_STATE[stateArg] || stateArg;
      const stateQuery = new URLSearchParams(window.location.search).get('state');
      if (stateQuery) return CODE_TO_STATE[stateQuery] || stateQuery;
    }
    return 'Telangana';
  });

  const [systemReducedMotion, setSystemReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [userReducedMotion, setUserReducedMotion] = useState<boolean | null>(() => {
    try {
      const saved = window.localStorage.getItem('icip_reduce_motion');
      return saved == null ? null : saved === 'true';
    } catch {
      return null;
    }
  });
  const reducedMotion = systemReducedMotion || userReducedMotion === true;

  const [showShortcuts, setShowShortcuts] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setSystemReducedMotion(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  const toggleReducedMotion = useCallback(() => {
    setUserReducedMotion(() => {
      const next = !reducedMotion;
      try {
        window.localStorage.setItem('icip_reduce_motion', String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, [reducedMotion]);

  // Dynamic Page Titles
  useEffect(() => {
    const baseTitle = 'FraudLens — Big Data Fraud Detection (Spark SQL)';
    switch (currentRoute) {
      case 'home':
        document.title = baseTitle;
        break;
      case 'overview':
        document.title = `Overview (${year}) — ${baseTitle}`;
        break;
      case 'map':
        document.title = `3D Geospatial Radar (${year}) — ${baseTitle}`;
        break;
      case 'state':
        document.title = `${selected} Dossier (${year}) — ${baseTitle}`;
        break;
      case 'analytics':
        document.title = `National Analytics (${year}) — ${baseTitle}`;
        break;
      case 'explorer':
        document.title = `Data Explorer (${year}) — ${baseTitle}`;
        break;
      case 'studio':
        document.title = `Dataset Studio 3D — ${baseTitle}`;
        break;
      case 'methodology':
        document.title = `Technical Specs & Methodology — ${baseTitle}`;
        break;
    }
  }, [currentRoute, year, selected]);

  // Sequence-guarded backend fetch
  const load = useCallback(async (y: number) => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError(null);
    setRetryCountdown(null);
    try {
      const [s, o, t, yr] = await Promise.all([
        fetchStates(y),
        fetchOverview(y),
        fetchTrends(),
        fetchYears(),
      ]);
      if (seq !== loadSeqRef.current) return;
      setStates(s.states);
      setOverview(o);
      setTrends(t.national_total);
      if (yr.years?.length) setYears(yr.years);
      setBackendOnline(true);
    } catch (e: unknown) {
      if (seq !== loadSeqRef.current) return;
      setBackendOnline(false);
      setError(e instanceof Error ? e.message : String(e));
      setRetryCountdown(5);
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void load(year);
  }, [year, load]);

  // Auto-retry countdown while backend is warming up
  useEffect(() => {
    if (retryCountdown === null) return;
    if (retryCountdown <= 0) {
      clearApiCache();
      void load(year);
      return;
    }
    const timer = window.setTimeout(() => {
      setRetryCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [retryCountdown, load, year]);

  // Historical matrix for Explorer
  const [history, setHistory] = useState<Map<string, Map<number, number>>>(new Map());
  const [matrixRows, setMatrixRows] = useState<MatrixRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetchMatrix(year);
        if (cancelled) return;
        setMatrixRows(res.matrix || []);
        const m = new Map<string, Map<number, number>>();
        for (const r of res.matrix || []) {
          const inner = new Map<number, number>();
          if (r.history) {
            for (const [k, v] of Object.entries(r.history)) {
              if (/^\d{4}$/.test(k) && typeof v === 'number') inner.set(Number(k), v);
            }
          }
          m.set(r.state_ut, inner);
        }
        setHistory(m);
      } catch {
        if (states.length > 0) {
          const m = new Map<string, Map<number, number>>();
          for (const s of states) {
            if (cancelled) return;
            try {
              const d = await fetchStateDetail(s.state_ut);
              const inner = new Map<number, number>();
              for (const [k, v] of Object.entries(d)) {
                if (/^\d{4}$/.test(k) && typeof v === 'number') inner.set(Number(k), v);
              }
              m.set(s.state_ut, inner);
            } catch {
              /* ignore */
            }
          }
          if (!cancelled) setHistory(new Map(m));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [year, states]);

  // History API Navigation
  const navigateTo = useCallback(
    (route: AppRoute, path: string) => {
      setCurrentRoute(route);
      if (typeof window !== 'undefined') {
        let finalPath = path;
        if (route === 'state' && !path.includes('/state/')) {
          const code = STATE_TO_CODE[selected] || selected;
          finalPath = `/app/state/${code}`;
        }
        if (year !== 2024 && route !== 'home') {
          finalPath += `?year=${year}`;
        }
        window.history.pushState(null, '', finalPath);
        window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
      }
    },
    [selected, year, reducedMotion],
  );

  // Popstate listener
  useEffect(() => {
    const handlePopState = () => {
      const { route, stateArg } = parsePathname(window.location.pathname);
      setCurrentRoute(route);
      if (stateArg) {
        setSelected(CODE_TO_STATE[stateArg] || stateArg);
      }
      const p = new URLSearchParams(window.location.search);
      const y = parseInt(p.get('year') || '', 10);
      if (y >= 2020 && y <= 2024) setYear(y);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Sync URL with current year & state
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (year === 2024 || currentRoute === 'home') url.searchParams.delete('year');
    else url.searchParams.set('year', String(year));
    if (currentRoute === 'state') {
      const code = STATE_TO_CODE[selected] || selected;
      url.pathname = `/app/state/${encodeURIComponent(code)}`;
    }
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }, [currentRoute, selected, year]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }
      if (e.key === '0') navigateTo('home', '/');
      else if (e.key === '1') navigateTo('overview', '/app');
      else if (e.key === '2') navigateTo('map', '/app/map');
      else if (e.key === '3') {
        const code = STATE_TO_CODE[selected] || selected;
        navigateTo('state', `/app/state/${code}`);
      } else if (e.key === '4') navigateTo('analytics', '/app/analytics');
      else if (e.key === '5') navigateTo('explorer', '/app/data');
      else if (e.key === '6') navigateTo('studio', '/app/studio');
      else if (e.key === '7') navigateTo('fraud', '/app/fraud');
      else if (e.key === '8') navigateTo('sql', '/app/sql');
      else if (e.key === '9') navigateTo('methodology', '/app/method');
      else if (e.key === '?') setShowShortcuts((s) => !s);
      else if (e.key === 'Escape') {
        setShowShortcuts(false);
        setIsCommandPaletteOpen(false);
        setIsMobileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigateTo, selected]);

  const handleSelectState = useCallback(
    (name: string) => {
      if (!name) return;
      setSelected(name);
      const code = STATE_TO_CODE[name] || name;
      navigateTo('state', `/app/state/${code}`);
    },
    [navigateTo],
  );

  const retry = useCallback(() => {
    clearApiCache();
    setHistory(new Map());
    void load(year);
  }, [load, year]);

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      <MotionPreferenceProvider reducedMotion={reducedMotion}>
        <div className={`fraudlens-root platform-root dark ${reducedMotion ? 'reduce-motion' : ''}`}>
          {/* Subtle 60px Neon Cyber Grid Backdrop (Video 1 aesthetic) */}
          <div className="grid-bg" aria-hidden="true" />

          <a className="skip-to-content-link" href="#main-content">
            Skip to main content
          </a>

          {/* Fixed Translucent Top Bar (Video 1 aesthetic) */}
          <Sidebar
            currentRoute={currentRoute}
            onNavigate={navigateTo}
            selectedState={selected}
            year={year}
            years={years}
            onYearChange={setYear}
            backendOnline={backendOnline}
            onOpenPalette={() => setIsCommandPaletteOpen(true)}
            onOpenShortcuts={() => setShowShortcuts(true)}
            isMobileOpen={isMobileOpen}
            onOpenMobile={() => setIsMobileOpen(true)}
            onCloseMobile={() => setIsMobileOpen(false)}
          />

          <div className="fl-shell-body">
            {/* Persistent Sub-Bar Context Strip on Dashboard Routes */}
            {currentRoute !== 'home' && currentRoute !== 'map' && (
              <div className="page-context-bar" aria-label="Breadcrumb">
                <span className="context-root-tag">FRAUDLENS // SPARK SQL</span>
                <ChevronRight size={13} aria-hidden="true" />
                <strong>
                  {{
                    home: 'HOME',
                    overview: 'OVERVIEW',
                    map: '3D MAP',
                    state: 'STATE DOSSIER',
                    analytics: 'NATIONAL ANALYTICS',
                    analytics3d: '3D ANALYTICS WORKBENCH',
                    explorer: 'DATA EXPLORER',
                    studio: 'DATASET STUDIO 3D',
                    fraud: 'FRAUD DETECTION ENGINE',
                    sql: 'SPARK SQL EXPLORER',
                    methodology: 'SPECS & METHODOLOGY',
                  }[currentRoute]}
                </strong>
                <span className="page-context-selection">
                  {currentRoute === 'state' ? selected.toUpperCase() : `CYCLE ${year}`}
                </span>
              </div>
            )}

            {/* Honest API Error / Warming Banner */}
            {error && (
              <div className="error-callout global-error" role="alert">
                <AlertTriangle size={17} className="error-icon" />
                <div className="error-content">
                  <strong>Spark SQL Backend Unavailable — {error}</strong>
                  <p>
                    Start the API with <code>uvicorn backend.main:app --port 8000</code> (or <code>npm start</code>).
                    {retryCountdown !== null && ` Retrying automatically in ${retryCountdown}s…`}
                  </p>
                </div>
                <button type="button" className="primary-btn" onClick={retry}>
                  <RefreshCw size={13} /> Reconnect
                </button>
              </div>
            )}

            {/* Main Page Viewport */}
            <main
              className={`app-main-viewport ${
                currentRoute === 'map'
                  ? 'viewport-map-cockpit'
                  : currentRoute === 'home'
                    ? 'viewport-home-showcase'
                    : 'viewport-editorial'
              }`}
              id="main-content"
            >
              <AnimatePresence mode="sync">
                <motion.div
                  key={currentRoute}
                  className="route-animation-container"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: motionTokens.duration.panel, ease: motionTokens.ease.out }}
                >
                  {currentRoute === 'home' && (
                    <ErrorBoundary label="Home">
                      <HomeLanding
                        year={year}
                        years={years}
                        onYearChange={setYear}
                        overview={overview}
                        states={states}
                        trends={trends}
                        loading={loading}
                        backendOnline={backendOnline}
                        onNavigate={navigateTo}
                        onSelectState={handleSelectState}
                        onRefresh={retry}
                      />
                    </ErrorBoundary>
                  )}

                  {currentRoute === 'overview' && (
                    <ErrorBoundary label="Overview">
                      <Overview
                        year={year}
                        years={years}
                        onYearChange={setYear}
                        overview={overview}
                        states={states}
                        trends={trends}
                        loading={loading}
                        selected={selected}
                        dark={true}
                        onSelect={handleSelectState}
                        onNavigate={(r, path) => navigateTo(r, path)}
                      />
                    </ErrorBoundary>
                  )}

                  {currentRoute === 'map' && (
                    <ErrorBoundary label="3D Map">
                      <MapSection
                        year={year}
                        years={years}
                        onYearChange={setYear}
                        states={states}
                        matrixRows={matrixRows}
                        loading={loading}
                        selected={selected}
                        dark={true}
                        onSelect={(name) => setSelected(name)}
                        onOpenDossier={(name) => handleSelectState(name)}
                      />
                    </ErrorBoundary>
                  )}

                  {currentRoute === 'state' && (
                    <ErrorBoundary label="State Dossier">
                      <StateIntelligence
                        selected={selected}
                        year={year}
                        years={years}
                        states={states}
                        overview={overview}
                        trends={trends}
                        loading={loading}
                        dark={true}
                        onOpenMap={() => navigateTo('map', '/app/map')}
                        onSelect={handleSelectState}
                      />
                    </ErrorBoundary>
                  )}

                  {currentRoute === 'analytics' && (
                    <ErrorBoundary label="National Analytics">
                      <NationalAnalytics
                        year={year}
                        years={years}
                        states={states}
                        trends={trends}
                        overview={overview}
                        loading={loading}
                        onSelect={handleSelectState}
                        onYearChange={setYear}
                      />
                    </ErrorBoundary>
                  )}

                  {currentRoute === 'analytics3d' && (
                    <ErrorBoundary label="3D Analytics">
                      <Suspense fallback={<div className="studio-chart-error" role="status">Initializing 3D Analytics Workbench…</div>}>
                        <Analytics3D
                          year={year}
                          years={years}
                          matrixRows={matrixRows}
                          loading={loading}
                          onYearChange={setYear}
                          onSelectState={handleSelectState}
                        />
                      </Suspense>
                    </ErrorBoundary>
                  )}

                  {currentRoute === 'explorer' && (
                    <ErrorBoundary label="Data Explorer">
                      <DataExplorer
                        states={states}
                        years={years}
                        year={year}
                        loading={loading}
                        onSelect={handleSelectState}
                        history={history}
                        matrixRows={matrixRows}
                      />
                    </ErrorBoundary>
                  )}

                  {currentRoute === 'studio' && (
                    <ErrorBoundary label="Dataset Studio">
                      <Suspense fallback={<div className="studio-chart-error" role="status">Initializing 3D Dataset Studio…</div>}>
                        <DatasetStudio
                          dark={true}
                          onOpenFraudScan={(dsId) => {
                            setFraudDatasetId(dsId);
                            navigateTo('fraud', '/app/fraud');
                          }}
                        />
                      </Suspense>
                    </ErrorBoundary>
                  )}

                  {currentRoute === 'fraud' && (
                    <ErrorBoundary label="Fraud Detection Engine">
                      <FraudDetection initialDatasetId={fraudDatasetId} />
                    </ErrorBoundary>
                  )}

                  {currentRoute === 'sql' && (
                    <ErrorBoundary label="Spark SQL Explorer">
                      <SparkSqlExplorer />
                    </ErrorBoundary>
                  )}

                  {currentRoute === 'methodology' && (
                    <ErrorBoundary label="Technical Specs">
                      <Methodology />
                    </ErrorBoundary>
                  )}
                </motion.div>
              </AnimatePresence>
            </main>

            {/* Shared Footer on Editorial / Home Routes */}
            {currentRoute !== 'map' && (
              <footer className="fl-footer">
                <div className="footer-inner">
                  <div className="footer-brand">
                    <FraudLensMark size={18} />
                    <span>FraudLens</span>
                  </div>
                  <div className="footer-links">
                    <button type="button" className="footer-link" onClick={() => navigateTo('home', '/')}>HOME</button>
                    <button type="button" className="footer-link" onClick={() => navigateTo('overview', '/app')}>OVERVIEW</button>
                    <button type="button" className="footer-link" onClick={() => navigateTo('map', '/app/map')}>3D MAP</button>
                    <button type="button" className="footer-link" onClick={() => navigateTo('analytics', '/app/analytics')}>ANALYTICS</button>
                    <button type="button" className="footer-link" onClick={() => navigateTo('analytics3d', '/app/3d-analytics')}>3D CHARTS</button>
                    <button type="button" className="footer-link" onClick={() => navigateTo('explorer', '/app/data')}>EXPLORER</button>
                    <button type="button" className="footer-link" onClick={() => navigateTo('studio', '/app/studio')}>STUDIO</button>
                    <button type="button" className="footer-link" onClick={() => navigateTo('fraud', '/app/fraud')}>FRAUD</button>
                    <button type="button" className="footer-link" onClick={() => navigateTo('sql', '/app/sql')}>SPARK SQL</button>
                    <button type="button" className="footer-link" onClick={() => navigateTo('methodology', '/app/method')}>SPECS</button>
                  </div>
                  <div className="footer-copy">
                    <span>Big Data Fraud &amp; Cybercrime Detection Platform · Powered by Apache Spark SQL</span>
                    <span>Source: Crime in India (2020–2024), Press Information Bureau</span>
                  </div>
                </div>
              </footer>
            )}
          </div>

          {/* Keyboard Shortcuts Modal */}
          <AnimatePresence>
            {showShortcuts && (
              <div className="modal-backdrop" onClick={() => setShowShortcuts(false)}>
                <motion.div
                  className="shortcuts-dialog"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 10 }}
                  transition={{ duration: 0.2 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="dialog-header">
                    <div className="dialog-title-wrap">
                      <Command size={18} />
                      <h3>Keyboard Shortcuts</h3>
                    </div>
                    <button type="button" className="dialog-close" onClick={() => setShowShortcuts(false)}>
                      ✕
                    </button>
                  </div>
                  <div className="shortcuts-grid">
                    <div className="shortcut-row"><kbd>Ctrl/⌘ K</kbd> <span>Command Palette</span></div>
                    <div className="shortcut-row"><kbd>0</kbd> <span>Home Showcase</span></div>
                    <div className="shortcut-row"><kbd>1</kbd> <span>Overview Dashboard</span></div>
                    <div className="shortcut-row"><kbd>2</kbd> <span>India 3D Map</span></div>
                    <div className="shortcut-row"><kbd>3</kbd> <span>State Dossier</span></div>
                    <div className="shortcut-row"><kbd>4</kbd> <span>National Analytics</span></div>
                    <div className="shortcut-row"><kbd>5</kbd> <span>Data Explorer</span></div>
                    <div className="shortcut-row"><kbd>6</kbd> <span>Dataset Studio 3D</span></div>
                    <div className="shortcut-row"><kbd>7</kbd> <span>Fraud Detection Engine</span></div>
                    <div className="shortcut-row"><kbd>8</kbd> <span>Spark SQL Explorer</span></div>
                    <div className="shortcut-row"><kbd>9</kbd> <span>Specs &amp; Methodology</span></div>
                    <div className="shortcut-row">
                      <kbd>Motion</kbd>
                      <button type="button" className="shortcut-toggle-btn" onClick={toggleReducedMotion}>
                        {reducedMotion ? 'Reduced (On)' : 'Standard (Off)'}
                      </button>
                    </div>
                    <div className="shortcut-row"><kbd>?</kbd> <span>Toggle Shortcuts</span></div>
                    <div className="shortcut-row"><kbd>Esc</kbd> <span>Close Dialog</span></div>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          {/* Command Palette */}
          <CommandPalette
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            onNavigate={navigateTo}
            onSelectState={handleSelectState}
            onSelectYear={setYear}
            onToggleTheme={toggleReducedMotion}
            states={states}
            years={years}
            currentYear={year}
            dark={true}
          />
        </div>
      </MotionPreferenceProvider>
    </MotionConfig>
  );
}

type MapDataMode = 'cases' | 'yoy' | 'share' | 'caseload' | 'suspicious';

const KARNATAKA_CITY_COORDS: Record<string, { lon: number; lat: number }> = {
  Bengaluru: { lon: 77.5946, lat: 12.9716 },
  Mysuru: { lon: 76.6394, lat: 12.2958 },
  Mangaluru: { lon: 74.856, lat: 12.9141 },
  Hubballi: { lon: 75.124, lat: 15.3647 },
  Belagavi: { lon: 74.4977, lat: 15.8497 },
};

/** Full-Viewport 3D Geospatial Data-Driven Cockpit */
function MapSection({
  year,
  years,
  onYearChange,
  states,
  matrixRows,
  loading,
  selected,
  dark,
  onSelect,
  onOpenDossier,
}: {
  year: number;
  years: number[];
  onYearChange: (y: number) => void;
  states: StateRow[];
  matrixRows: MatrixRow[];
  loading: boolean;
  selected: string | null;
  dark: boolean;
  onSelect: (name: string) => void;
  onOpenDossier: (name: string) => void;
}) {
  const reducedMotion = useMotionReduced();
  const [activeJurisdiction, setActiveJurisdiction] = useState<string | null>(selected || 'Telangana');
  const [isPlayingTimelapse, setIsPlayingTimelapse] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareTarget, setCompareTarget] = useState<string>('Karnataka');
  const [dataMode, setDataMode] = useState<MapDataMode>('cases');
  const [intelRows, setIntelRows] = useState<JurisdictionIntelligenceRow[]>([]);
  const [fraudRes, setFraudRes] = useState<FraudDetectionResponse | null>(null);

  useEffect(() => {
    if (selected) setActiveJurisdiction(selected);
  }, [selected]);

  useEffect(() => {
    let alive = true;
    fetchJurisdictionIntelligence(year)
      .then((res) => {
        if (alive) setIntelRows(res.jurisdictions);
      })
      .catch(() => {
        if (alive) setIntelRows([]);
      });
    return () => {
      alive = false;
    };
  }, [year]);

  useEffect(() => {
    let alive = true;
    runFraudDetection({ limit: 50 })
      .then((res) => {
        if (alive) setFraudRes(res);
      })
      .catch(() => {
        if (alive) setFraudRes(null);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (reducedMotion) setIsPlayingTimelapse(false);
    if (reducedMotion || !isPlayingTimelapse || years.length === 0) return;
    const timer = setInterval(() => {
      const idx = years.indexOf(year);
      const nextIdx = idx >= 0 ? (idx + 1) % years.length : 0;
      onYearChange(years[nextIdx]);
    }, 2200);
    return () => clearInterval(timer);
  }, [isPlayingTimelapse, years, year, onYearChange, reducedMotion]);

  const { mapValues, metricLabel, colorScale, formatter, cityMarkers, modeNotice } = useMemo(() => {
    const out = new Map<string, number>();
    if (dataMode === 'yoy') {
      for (const r of matrixRows) {
        if (r.yoy_change !== null) out.set(r.state_ut, r.yoy_change);
      }
      return {
        mapValues: out,
        metricLabel: 'YoY Change %',
        colorScale: 'diverging' as const,
        formatter: (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`,
        cityMarkers: [] as CityMarker[],
        modeNotice: year === 2020 ? 'YoY growth begins in 2021 against 2020 baseline.' : null,
      };
    }
    if (dataMode === 'share') {
      for (const r of matrixRows) out.set(r.state_ut, r.share);
      return {
        mapValues: out,
        metricLabel: 'National Share %',
        colorScale: 'sequential' as const,
        formatter: (v: number) => `${v.toFixed(1)}%`,
        cityMarkers: [] as CityMarker[],
        modeNotice: null,
      };
    }
    if (dataMode === 'caseload') {
      for (const r of intelRows) {
        if (r.cases_per_station !== null) out.set(r.state_ut, r.cases_per_station);
      }
      return {
        mapValues: out,
        metricLabel: 'Cases / Cyber Station',
        colorScale: 'sequential' as const,
        formatter: (v: number) => `${v.toFixed(1)}`,
        cityMarkers: [] as CityMarker[],
        modeNotice:
          'Analytical Spark SQL JOIN: official FIRs divided by seeded cyber-station capacity (not official dispatch data).',
      };
    }
    if (dataMode === 'suspicious') {
      const totalFlagged = fraudRes?.summary.suspicious_records_identified ?? 0;
      if (fraudRes) {
        out.set('Karnataka', totalFlagged);
      }
      const markers: CityMarker[] = (fraudRes?.by_city || [])
        .filter((c) => c.city in KARNATAKA_CITY_COORDS && c.suspicious_count > 0)
        .map((c) => ({
          name: c.city,
          lon: KARNATAKA_CITY_COORDS[c.city].lon,
          lat: KARNATAKA_CITY_COORDS[c.city].lat,
          value: c.suspicious_count,
          subtitle: `${c.suspicious_count} flagged / ${c.total_transactions} tx`,
        }));
      return {
        mapValues: out,
        metricLabel: 'Suspicious Tx Anomalies',
        colorScale: 'sequential' as const,
        formatter: (v: number) => `${Math.round(v)} flagged`,
        cityMarkers: markers,
        modeNotice:
          'Algorithmic transaction anomalies (data/demo/transactions.csv) cover 5 Karnataka cities only; gray states have no transaction log coverage.',
      };
    }

    for (const s of states) out.set(s.state_ut, s.cases);
    return {
      mapValues: out,
      metricLabel: 'Registered Cases',
      colorScale: 'sequential' as const,
      formatter: (v: number) => Math.round(v).toLocaleString('en-IN'),
      cityMarkers: [] as CityMarker[],
      modeNotice: null,
    };
  }, [dataMode, states, matrixRows, intelRows, fraudRes, year]);

  const sortedStates = useMemo(() => [...states].sort((a, b) => b.cases - a.cases), [states]);
  const activeRow = useMemo(
    () => states.find((s) => s.state_ut === activeJurisdiction) || null,
    [states, activeJurisdiction],
  );
  const activeMatrix = useMemo(
    () => matrixRows.find((m) => m.state_ut === activeJurisdiction) || null,
    [matrixRows, activeJurisdiction],
  );
  const activeIntel = useMemo(
    () => intelRows.find((r) => r.state_ut === activeJurisdiction) || null,
    [intelRows, activeJurisdiction],
  );
  const compareRow = useMemo(
    () => states.find((s) => s.state_ut === compareTarget) || null,
    [states, compareTarget],
  );
  const compareMatrix = useMemo(
    () => matrixRows.find((m) => m.state_ut === compareTarget) || null,
    [matrixRows, compareTarget],
  );
  const nationalTotal = useMemo(() => states.reduce((acc, s) => acc + s.cases, 0), [states]);

  const rank = useMemo(() => {
    if (!activeJurisdiction) return 0;
    const idx = sortedStates.findIndex((s) => s.state_ut === activeJurisdiction);
    return idx >= 0 ? idx + 1 : 0;
  }, [sortedStates, activeJurisdiction]);

  const compareRank = useMemo(() => {
    if (!compareTarget) return 0;
    const idx = sortedStates.findIndex((s) => s.state_ut === compareTarget);
    return idx >= 0 ? idx + 1 : 0;
  }, [sortedStates, compareTarget]);

  const share =
    activeRow && nationalTotal > 0 ? ((activeRow.cases / nationalTotal) * 100).toFixed(1) : '—';

  const dataModeSelector = (
    <div className="map-data-mode-group" role="group" aria-label="Map data encoding">
      {(
        [
          { id: 'cases', label: 'Reported Cases' },
          { id: 'yoy', label: 'YoY Growth %' },
          { id: 'share', label: 'National Share' },
          { id: 'caseload', label: 'Caseload / Station' },
          { id: 'suspicious', label: 'Suspicious Tx' },
        ] as Array<{ id: MapDataMode; label: string }>
      ).map((m) => (
        <button
          key={m.id}
          type="button"
          className={`map-data-mode-btn ${dataMode === m.id ? 'active' : ''}`}
          onClick={() => setDataMode(m.id)}
        >
          {m.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="map-cockpit-root">
      <div className="map-cockpit-canvas-wrap">
        <Suspense fallback={<MapFallback />}>
          <IndiaMap3D
            cases={mapValues}
            selected={activeJurisdiction}
            compareTarget={compareMode ? compareTarget : null}
            year={year}
            dark={dark}
            metricName={metricLabel}
            colorScale={colorScale}
            valueFormatter={formatter}
            cityMarkers={cityMarkers}
            dataModeSlot={dataModeSelector}
            onSelect={(name) => {
              if (compareMode && activeJurisdiction && activeJurisdiction !== name) {
                setCompareTarget(name);
              } else {
                setActiveJurisdiction(name);
                onSelect(name);
              }
            }}
          />
        </Suspense>
      </div>

      {/* Right Spatial Inspector & Comparison Panel (Zero canvas overlap) */}
      <aside className="map-inspector-sidebar" aria-label="Jurisdiction inspector">
        <div className="inspector-topbar-controls">
          <button
            type="button"
            className={`hud-btn ${isPlayingTimelapse ? 'active' : ''}`}
            onClick={() => setIsPlayingTimelapse(!isPlayingTimelapse)}
            disabled={reducedMotion}
            aria-label={isPlayingTimelapse ? 'Pause time-lapse' : 'Play time-lapse'}
          >
            {isPlayingTimelapse ? 'Pause ⏸' : 'Play Years ▶'}
          </button>

          <button
            type="button"
            className={`hud-btn ${compareMode ? 'active' : ''}`}
            onClick={() => setCompareMode(!compareMode)}
          >
            {compareMode ? 'Exit Compare ✕' : 'Compare ⇄'}
          </button>
        </div>

        {compareMode && (
          <div className="hud-compare-hint">
            Click a 2nd jurisdiction on the map or pick below:
            <select
              aria-label="Compare against jurisdiction"
              value={compareTarget}
              onChange={(e) => setCompareTarget(e.target.value)}
            >
              {sortedStates.map((s) => (
                <option key={s.state_ut} value={s.state_ut}>
                  {s.state_ut}
                </option>
              ))}
            </select>
          </div>
        )}

        {modeNotice && <div className="hud-mode-notice">{modeNotice}</div>}

        {activeRow ? (
          <div className="inspector-cards-stack">
            <div className="drawer-main-info">
              <div className="drawer-meta-tag">
                <span>{activeRow.category.toUpperCase()}</span>
                <span className="meta-sep">·</span>
                <span>RANK #{rank} OF {states.length}</span>
                <span className="meta-sep">·</span>
                <span>{share}% SHARE</span>
                {activeMatrix?.yoy_change !== null && activeMatrix?.yoy_change !== undefined && (
                  <>
                    <span className="meta-sep">·</span>
                    <span>
                      YoY {activeMatrix.yoy_change > 0 ? `+${activeMatrix.yoy_change}%` : `${activeMatrix.yoy_change}%`}
                    </span>
                  </>
                )}
              </div>
              <h3 className="drawer-state-name">{activeRow.state_ut}</h3>
              <div className="drawer-metric-row">
                <span className="drawer-metric-num tabular-num">
                  {activeRow.cases.toLocaleString('en-IN')}
                </span>
                <span className="drawer-metric-sub">Registered cases ({year})</span>
              </div>

              {activeMatrix && activeMatrix.sparkline.length > 0 && (
                <div className="drawer-sparkline-row" aria-label="2020 to 2024 trend">
                  {activeMatrix.sparkline.map((v, idx) => {
                    const maxSp = Math.max(...activeMatrix.sparkline, 1);
                    const pct = Math.max(14, Math.round((v / maxSp) * 100));
                    const yr = 2020 + idx;
                    return (
                      <div key={yr} className="drawer-spark-col" title={`${yr}: ${v.toLocaleString('en-IN')} cases`}>
                        <div className={`drawer-spark-bar ${yr === year ? 'active' : ''}`} style={{ height: `${pct}%` }} />
                        <span>{String(yr).slice(2)}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="drawer-chips-row">
                {activeIntel?.cases_per_station !== null && activeIntel?.cases_per_station !== undefined && (
                  <span className="drawer-intel-chip">
                    {activeIntel.cases_per_station} cases/station
                  </span>
                )}
                {activeRow.state_ut === 'Karnataka' && fraudRes && (
                  <span className="drawer-intel-chip drawer-intel-chip--warn">
                    {fraudRes.summary.suspicious_records_identified} demo tx flagged
                  </span>
                )}
              </div>
            </div>

            {compareMode && compareRow && (
              <div className="drawer-compare-info">
                <div className="drawer-meta-tag">
                  <span>COMPARISON BENCHMARK</span>
                  <span className="meta-sep">·</span>
                  <span>RANK #{compareRank}</span>
                  {compareMatrix?.cagr_5yr !== null && compareMatrix?.cagr_5yr !== undefined && (
                    <>
                      <span className="meta-sep">·</span>
                      <span>5Y CAGR {compareMatrix.cagr_5yr}%</span>
                    </>
                  )}
                </div>
                <h3 className="drawer-state-name">{compareRow.state_ut}</h3>
                <div className="drawer-metric-row">
                  <span className="drawer-metric-num tabular-num">
                    {compareRow.cases.toLocaleString('en-IN')}
                  </span>
                  <span className="drawer-metric-sub">
                    Δ {Math.abs(activeRow.cases - compareRow.cases).toLocaleString('en-IN')} cases (
                    {activeRow.cases > compareRow.cases
                      ? 'lower'
                      : activeRow.cases < compareRow.cases
                        ? 'higher'
                        : 'equal'}
                    )
                  </span>
                </div>
              </div>
            )}

            <div className="drawer-actions">
              <button
                type="button"
                className="primary-btn drawer-dossier-btn"
                onClick={() => onOpenDossier(activeRow.state_ut)}
              >
                <span>Open State Dossier</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        ) : (
          <div className="drawer-main-info">
            <div className="drawer-meta-tag">
              <span>{loading ? 'SYNCHRONIZING SPARK SQL…' : 'NO JURISDICTION DATA'}</span>
            </div>
            <h3 className="drawer-state-name">{activeJurisdiction ?? 'India 3D Map'}</h3>
            <div className="drawer-metric-row">
              <span className="drawer-metric-sub">
                {loading
                  ? 'Projecting boundaries while Spark SQL loads case volumes…'
                  : 'Click any jurisdiction on the 3D map once data is available.'}
              </span>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
