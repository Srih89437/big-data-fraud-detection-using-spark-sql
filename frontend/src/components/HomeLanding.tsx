// Big Data Fraud Detection for Crime and Law Enforcement Using Spark SQL
// Editorial Intelligence Showcase — zero synthetic bars, zero gadget bezels, 100% live Spark SQL data.

import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Box,
  Check,
  Cpu,
  Database,
  Filter,
  Globe,
  Map as MapIcon,
  RefreshCw,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import type { OverviewResponse, StateRow, TrendPoint } from '../lib/types';
import type { AppRoute } from './Sidebar';

export interface HomeLandingProps {
  year: number;
  years: number[];
  onYearChange: (y: number) => void;
  overview: OverviewResponse | null;
  states: StateRow[];
  trends: TrendPoint[];
  loading: boolean;
  backendOnline: boolean;
  onNavigate: (route: AppRoute, path: string) => void;
  onSelectState: (name: string) => void;
  onRefresh: () => void;
}

const fmt = (n: number) => n.toLocaleString('en-IN');

const PLATFORM_PILLARS = [
  {
    num: '01',
    title: 'Apache Spark SQL Catalyst Engine',
    desc: 'Executes window functions (LAG, RANK, STDDEV_POP), SQL STACK normalization, and cross-dataset joins across 9 cached Spark views.',
    route: 'sql' as AppRoute,
    path: '/app/sql',
    cta: 'Open SQL Explorer',
  },
  {
    num: '02',
    title: '3D India Geospatial Cartography',
    desc: 'Lambert Conic Conformal unit-extruded R3F WebGL scene covering all 28 States and 8 Union Territories with 5 live metric encodings.',
    route: 'map' as AppRoute,
    path: '/app/map',
    cta: 'Launch 3D India Map',
  },
  {
    num: '03',
    title: 'Multi-Rule Fraud Anomaly Engine',
    desc: 'Configurable global/city Z-score outliers, duplicate ID replay, rapid account burst velocity, and human investigation triage.',
    route: 'fraud' as AppRoute,
    path: '/app/fraud',
    cta: 'Open Fraud Workbench',
  },
  {
    num: '04',
    title: '3D Analytics & Dataset Studio',
    desc: 'Dedicated 3D state landscapes, 2020–2024 historical trends, Table 9A fraud domains, jurisdiction comparisons, and Spark CSV profiling.',
    route: 'analytics3d' as AppRoute,
    path: '/app/3d-analytics',
    cta: 'Explore 3D Analytics',
  },
];

export function HomeLanding({
  year,
  years,
  onYearChange,
  overview,
  states,
  trends,
  loading,
  backendOnline,
  onNavigate,
  onSelectState,
  onRefresh,
}: HomeLandingProps) {
  const [tableFilter, setTableFilter] = useState<'all' | 'State' | 'Union Territory'>('all');
  const [tableSortDesc, setTableSortDesc] = useState(true);

  const sortedStates = useMemo(() => {
    const filtered = states.filter((s) => tableFilter === 'all' || s.category === tableFilter);
    return [...filtered].sort((a, b) => (tableSortDesc ? b.cases - a.cases : a.cases - b.cases));
  }, [states, tableFilter, tableSortDesc]);

  const topTableRows = useMemo(() => sortedStates.slice(0, 8), [sortedStates]);
  const top12Bars = useMemo(
    () => [...states].sort((a, b) => b.cases - a.cases).slice(0, 12),
    [states],
  );
  const maxBar = Math.max(1, top12Bars[0]?.cases ?? 1);

  const totalCases = overview?.total_cases ?? null;
  const top5Cases = useMemo(
    () =>
      [...states]
        .sort((a, b) => b.cases - a.cases)
        .slice(0, 5)
        .reduce((sum, s) => sum + s.cases, 0),
    [states],
  );
  const top5Share =
    totalCases && totalCases > 0 ? ((top5Cases / totalCases) * 100).toFixed(1) : null;

  const yoyPct = useMemo(() => {
    const cur = trends.find((t) => t.year === year)?.cases;
    const prev = trends.find((t) => t.year === year - 1)?.cases;
    if (cur == null || prev == null || prev === 0) return null;
    return (((cur - prev) / prev) * 100).toFixed(1);
  }, [trends, year]);

  return (
    <div className="home-landing-root">
      {/* Editorial Platform Hero */}
      <section className="home-hero-panel">
        <div className="home-hero-left">
          <div className="home-eyebrow">
            <span className={`dash-live-dot ${backendOnline ? '' : 'offline'}`}>
              ● {backendOnline ? 'SPARK SQL 4.0.1 CONNECTED' : 'CONNECTING TO SPARK API'}
            </span>
            <span>BIG DATA TOOLS &amp; TECHNIQUES</span>
          </div>

          <h1 className="home-hero-title">
            Big Data Fraud Detection for Crime and Law Enforcement Using Spark SQL
          </h1>

          <p className="home-hero-lead">
            An integrated geospatial and analytical intelligence platform uniting official{' '}
            <em>Crime in India</em> statewise records (2020–2024 across all 36 jurisdictions), Table 9A statutory
            crime heads, configurable Spark SQL anomaly detection, and interactive 3D visualizations.
          </p>

          <div className="home-cta-row">
            <button
              type="button"
              className="btn-primary"
              onClick={() => onNavigate('map', '/app/map')}
            >
              <MapIcon size={15} />
              <span>Open 3D India Map</span>
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => onNavigate('analytics3d', '/app/3d-analytics')}
            >
              <Box size={15} />
              <span>3D Analytics</span>
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => onNavigate('fraud', '/app/fraud')}
            >
              <ShieldAlert size={15} />
              <span>Fraud Detection</span>
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => onNavigate('sql', '/app/sql')}
            >
              <Terminal size={15} />
              <span>Spark SQL Console</span>
            </button>
          </div>
        </div>

        {/* Live Reconciled Telemetry Summary */}
        <div className="home-live-summary-card">
          <div className="summary-card-head">
            <span>RECONCILED SNAPSHOT ({year})</span>
            <button
              type="button"
              className="dash-refresh-btn"
              onClick={onRefresh}
              title="Refresh Spark SQL telemetry"
              aria-label="Refresh telemetry"
            >
              <RefreshCw size={13} className={loading ? 'spin' : ''} />
            </button>
          </div>

          <div className="summary-kpi-stack">
            <div className="summary-kpi-row">
              <span>National Registered FIRs</span>
              <strong className="tabular-num">
                {totalCases != null ? fmt(totalCases) : loading ? 'Querying…' : 'Unavailable'}
              </strong>
            </div>
            <div className="summary-kpi-row">
              <span>Year-over-Year Trajectory</span>
              <strong className="tabular-num">
                {yoyPct !== null ? `${Number(yoyPct) >= 0 ? '+' : ''}${yoyPct}%` : '—'}
              </strong>
            </div>
            <div className="summary-kpi-row">
              <span>Top-5 Jurisdiction Concentration</span>
              <strong className="tabular-num">
                {top5Share !== null ? `${top5Share}% (${fmt(top5Cases)})` : '—'}
              </strong>
            </div>
            <div className="summary-kpi-row">
              <span>Coverage &amp; Boundary Set</span>
              <strong className="tabular-num">28 States + 8 UTs (36)</strong>
            </div>
          </div>

          <div className="summary-card-footer">
            <Globe size={13} />
            <span>Official source: Crime in India · Press Information Bureau (21 July 2026)</span>
          </div>
        </div>
      </section>

      {/* Four Architectural Modules */}
      <section className="home-pillars-grid" aria-label="Core modules">
        {PLATFORM_PILLARS.map((item) => (
          <div key={item.num} className="home-pillar-card">
            <div className="pillar-top">
              <span className="pillar-num">{item.num}</span>
              <h3>{item.title}</h3>
            </div>
            <p>{item.desc}</p>
            <button
              type="button"
              className="pillar-link-btn"
              onClick={() => onNavigate(item.route, item.path)}
            >
              <span>{item.cta}</span>
              <ArrowRight size={13} />
            </button>
          </div>
        ))}
      </section>

      {/* Live Spark SQL Watchlist & Top-12 Bar Comparison */}
      <section className="home-console-card">
        <div className="dash-card-header">
          <div className="panel-card-title">
            <Cpu size={16} />
            <span>Live Spark SQL Telemetry ({year})</span>
          </div>

          <div className="dash-header-actions">
            <div className="dash-year-mini" role="group" aria-label="Select year">
              {years.map((y) => (
                <button
                  type="button"
                  key={y}
                  className={`dash-year-btn ${year === y ? 'active' : ''}`}
                  onClick={() => onYearChange(y)}
                >
                  {y}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => onNavigate('overview', '/app')}
            >
              Full Overview <ArrowRight size={13} />
            </button>
          </div>
        </div>

        <div className="home-console-body">
          {/* Top-12 Horizontal Comparison (Strictly Real Data, No Synthetic Fallback) */}
          <div className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <BarChart3 size={15} />
                <span>Top 12 Jurisdictions ({year})</span>
              </div>
              <span className="muted-caption">Click bar to open State Dossier</span>
            </div>

            {top12Bars.length === 0 ? (
              <div className="dash-empty-cell">
                {loading
                  ? 'Executing Spark SQL query…'
                  : 'Jurisdiction figures unavailable while Spark API is offline.'}
              </div>
            ) : (
              <div className="clean-hbar-list">
                {top12Bars.map((s) => (
                  <button
                    key={s.state_ut}
                    type="button"
                    className="clean-hbar-row"
                    onClick={() => onSelectState(s.state_ut)}
                  >
                    <span className="hbar-name">{s.state_ut}</span>
                    <div className="hbar-track">
                      <div
                        className="hbar-fill"
                        style={{ width: `${Math.max(4, Math.round((s.cases / maxBar) * 100))}%` }}
                      />
                    </div>
                    <strong className="hbar-val tabular-num">{fmt(s.cases)}</strong>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Watchlist Table */}
          <div className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <Database size={15} />
                <span>Jurisdictions Watchlist</span>
              </div>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() =>
                  setTableFilter((f) =>
                    f === 'all' ? 'State' : f === 'State' ? 'Union Territory' : 'all',
                  )
                }
              >
                <Filter size={12} />
                <span>{tableFilter === 'all' ? 'All (36)' : tableFilter === 'State' ? 'States' : 'UTs'}</span>
              </button>
            </div>

            <div className="table-scroll" style={{ maxHeight: 360 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Jurisdiction</th>
                    <th>Category</th>
                    <th
                      className="sortable-col"
                      onClick={() => setTableSortDesc((d) => !d)}
                      style={{ cursor: 'pointer' }}
                    >
                      Cases ({year}) {tableSortDesc ? <ArrowDown size={11} /> : <ArrowUp size={11} />}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {topTableRows.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="empty-table-cell">
                        {loading ? 'Loading Spark SQL rows…' : 'Start FastAPI backend to load live rows.'}
                      </td>
                    </tr>
                  ) : (
                    topTableRows.map((row) => (
                      <tr
                        key={row.state_ut}
                        className="clickable-row"
                        onClick={() => onSelectState(row.state_ut)}
                      >
                        <td><strong>{row.state_ut}</strong></td>
                        <td>{row.category}</td>
                        <td className="mono-cell">{fmt(row.cases)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="home-watchlist-footer">
              <span><Check size={13} /> Zero fabricated records · Algorithmic anomalies strictly separated from FIR counts</span>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => onNavigate('explorer', '/app/data')}
              >
                Full 36-Row Matrix <ArrowRight size={12} />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
