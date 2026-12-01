// Overview of Fraud & Cybercrime Registrations powered by Apache Spark SQL
// Styled with the unified Neoconda + Video-2 Dark Telemetry UI.

import { useEffect, useMemo, useState, Suspense } from 'react';
import { motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ChevronRight,
  Cpu,
  ShieldAlert,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import { fetchBigDataTelemetry, runFraudDetection } from '../lib/api';
import type {
  BigDataTelemetryResponse,
  FraudDetectionResponse,
  OverviewResponse,
  StateRow,
  TrendPoint,
} from '../lib/types';
import { LazyIndiaMap3D as IndiaMap3D } from '../map/lazy';
import { CountUp, HeadlineReveal, Skeleton, TrendPill } from './ui';
import { MotionTabs } from './MotionControls';
import { StripeChartTooltip } from './MotionPrimitives';
import { useMotionReduced } from '../motion-preferences';

export interface OverviewProps {
  year: number;
  years: number[];
  onYearChange: (y: number) => void;
  overview: OverviewResponse | null;
  states: StateRow[];
  trends: TrendPoint[];
  loading: boolean;
  selected: string | null;
  dark: boolean;
  onSelect: (name: string) => void;
  onNavigate?: (route: 'fraud' | 'sql' | 'analytics', path: string) => void;
}

const fmt = (n: number) => n.toLocaleString('en-IN');

function calculateYearDelta(trends: TrendPoint[], year: number) {
  const cur = trends.find((t) => t.year === year)?.cases;
  const prev = trends.find((t) => t.year === year - 1)?.cases;
  if (cur == null || prev == null || prev === 0) return null;
  return ((cur - prev) / prev) * 100;
}

export function Overview({
  year,
  years,
  onYearChange,
  overview,
  states,
  trends,
  loading,
  selected,
  dark,
  onSelect,
  onNavigate,
}: OverviewProps) {
  const [trajectoryMode, setTrajectoryMode] = useState<'volume' | 'velocity' | 'pillars3d'>('volume');
  const [fraudSummary, setFraudSummary] = useState<FraudDetectionResponse | null>(null);
  const [telemetry, setTelemetry] = useState<BigDataTelemetryResponse | null>(null);
  const reducedMotion = useMotionReduced();

  useEffect(() => {
    let alive = true;
    runFraudDetection({ limit: 50 })
      .then((res) => {
        if (alive) setFraudSummary(res);
      })
      .catch(() => {
        /* keep null if offline */
      });
    fetchBigDataTelemetry()
      .then((res) => {
        if (alive) setTelemetry(res);
      })
      .catch(() => {
        /* keep null if offline */
      });
    return () => {
      alive = false;
    };
  }, []);

  const cases = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of states) m.set(s.state_ut, s.cases);
    return m;
  }, [states]);

  const hasStates = states.length > 0;
  const stateCount = hasStates ? states.filter((s) => s.category === 'State').length : null;
  const utCount = hasStates ? states.filter((s) => s.category === 'Union Territory').length : null;

  const sortedStates = useMemo(
    () => [...states].sort((a, b) => b.cases - a.cases),
    [states],
  );

  const topJurisdictions = useMemo(
    () => sortedStates.slice(0, 8),
    [sortedStates],
  );

  const highestCases = topJurisdictions[0]?.cases ?? null;
  const totalCases = overview?.total_cases ?? null;

  const trajectoryData = useMemo(() => {
    return trends.map((t, idx) => {
      const prevCases = idx > 0 ? trends[idx - 1]?.cases ?? null : null;
      const velocity =
        prevCases && prevCases > 0
          ? Math.round(((t.cases - prevCases) / prevCases) * 1000) / 10
          : null;
      return {
        year: String(t.year),
        cases: t.cases,
        velocity,
        isCurrent: t.year === year,
      };
    });
  }, [trends, year]);

  const yoyDelta = useMemo(() => calculateYearDelta(trends, year), [trends, year]);

  const top5Total = useMemo(
    () => sortedStates.slice(0, 5).reduce((sum, s) => sum + s.cases, 0),
    [sortedStates],
  );

  const top5Share =
    totalCases && totalCases > 0 ? ((top5Total / totalCases) * 100).toFixed(1) : null;

  const maxHistoricalCases = Math.max(...trends.map((t) => t.cases), 1);

  const pillarBars = useMemo(() => {
    const list = sortedStates.slice(0, 14);
    const max = list[0]?.cases || 1;
    return list.map((s) => ({
      code: s.state_ut.slice(0, 3).toUpperCase(),
      name: s.state_ut,
      cases: s.cases,
      pct: Math.max(12, Math.round((s.cases / max) * 100)),
    }));
  }, [sortedStates]);

  const statePct =
    overview && totalCases && totalCases > 0
      ? ((overview.state_cases / totalCases) * 100).toFixed(1)
      : null;
  const utPct =
    overview && totalCases && totalCases > 0
      ? ((overview.ut_cases / totalCases) * 100).toFixed(1)
      : null;

  return (
    <div className="overview-root">
      {/* Command Hero Header */}
      <section className="command-hero-header">
        <div className="hero-title-block">
          <div className="telemetry-tag-row">
            <span className="live-pulse-badge">
              <span>FRAUDLENS // SPARK SQL</span>
            </span>
            <span className="telemetry-separator">/</span>
            <span className="telemetry-meta">CALENDAR YEAR {year} · 36 JURISDICTIONS</span>
          </div>

          <HeadlineReveal className="hero-headline" text="Big Data Fraud & Cybercrime Intelligence" />
          <p className="hero-lead">
            Aggregated first information reports across 28 States and 8 Union Territories, analyzed with Apache Spark SQL.
          </p>
        </div>

        {/* Year Pill Timeline */}
        <div className="hero-timeline-card">
          <div className="timeline-header">
            <span className="timeline-title">REPORTING CYCLE</span>
            <span className="timeline-active-tag">{year}</span>
          </div>
          <MotionTabs
            value={year}
            options={years.map((item) => ({ value: item, label: item }))}
            onChange={onYearChange}
            label="Choose a reporting year"
            className="timeline-buttons-row"
            tabClassName="timeline-year-btn"
            indicatorClassName="timeline-pill-active"
          />
        </div>
      </section>

      {/* Main Grid: Video-2 KPI + Chart Console on left, 3D Geospatial Radar on right */}
      <div className="asymmetric-command-grid">
        <div className="command-primary-col">
          {/* National Volume Tile */}
          <div className="grand-volume-tile v2-card">
            <div className="grand-tile-header">
              <div className="tile-badge-group">
                <span className="tile-icon-box">
                  <ShieldAlert size={16} />
                </span>
                <span className="tile-label">REGISTERED CASES ({year})</span>
              </div>
              {yoyDelta !== null && (
                <TrendPill value={yoyDelta} label={`vs ${year - 1}`} />
              )}
            </div>

            <div className="grand-number-row">
              <div className="grand-display-number">
                {loading ? (
                  <Skeleton height={54} width={240} />
                ) : overview ? (
                  <CountUp value={overview.total_cases} />
                ) : (
                  <span className="unavailable-dash">—</span>
                )}
              </div>

              <div className="grand-sparkline-shelf">
                <div className="shelf-label">2020–2024 SERIES</div>
                <div className="micro-sparkline-bars">
                  {trends.map((t) => (
                    <div
                      key={t.year}
                      className={`micro-bar-col ${t.year === year ? 'active-col' : ''}`}
                      title={`${t.year}: ${fmt(t.cases)} cases`}
                    >
                      <div
                        className="micro-bar-fill"
                        style={{ height: `${Math.max(6, (t.cases / maxHistoricalCases) * 32)}px` }}
                      />
                      <span className="micro-bar-yr">{String(t.year).slice(2)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Split Distribution Bar */}
            <div className="split-distribution-shelf">
              <div className="split-meta-row">
                <div className="split-item">
                  <span className="split-dot state-dot" />
                  <span className="split-name">States ({stateCount ?? '—'}):</span>
                  <strong className="split-val tabular-num">
                    {overview ? fmt(overview.state_cases) : '—'}
                  </strong>
                  <span className="split-pct">({statePct ?? '—'}%)</span>
                </div>
                <div className="split-item">
                  <span className="split-dot ut-dot" />
                  <span className="split-name">Union Territories ({utCount ?? '—'}):</span>
                  <strong className="split-val tabular-num">
                    {overview ? fmt(overview.ut_cases) : '—'}
                  </strong>
                  <span className="split-pct">({utPct ?? '—'}%)</span>
                </div>
              </div>

              <div className="split-progress-track">
                <div
                  className="split-fill-states"
                  style={{ width: `${statePct ? Number(statePct) : 0}%` }}
                />
                <div
                  className="split-fill-uts"
                  style={{ width: `${utPct ? Number(utPct) : 0}%` }}
                />
              </div>
            </div>
          </div>

          {/* Trajectory Console Tile */}
          <div className="trajectory-console-tile v2-card">
            <div className="console-header-row">
              <div className="console-title-group">
                <TrendingUp size={16} className="console-icon" />
                <div>
                  <h3 className="console-title">Longitudinal Trajectory (2020–2024)</h3>
                  <p className="console-sub">Switch between volume trend, YoY velocity, and 3D jurisdiction pillars.</p>
                </div>
              </div>

              <MotionTabs
                value={trajectoryMode}
                options={[
                  { value: 'volume', label: 'Volume' },
                  { value: 'velocity', label: 'YoY %' },
                  { value: 'pillars3d', label: 'Top 10' },
                ]}
                onChange={setTrajectoryMode}
                label="Chart measure"
                className="trajectory-mode-switch"
                tabClassName="mode-btn"
              />
            </div>

            <div className="trajectory-chart-wrapper" aria-label="Registered cases chart">
              {trajectoryMode === 'pillars3d' ? (
                <ResponsiveContainer width="100%" height={230}>
                  <BarChart
                    data={pillarBars}
                    margin={{ top: 10, right: 10, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                    <XAxis
                      dataKey="code"
                      stroke="#94A3B8"
                      fontSize={10.5}
                      fontFamily="var(--font-mono)"
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#94A3B8"
                      fontSize={10.5}
                      fontFamily="var(--font-mono)"
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                    />
                    <ChartTooltip content={<StripeChartTooltip valueFormatter={(v) => fmt(v)} unit="cases" />} />
                    <Bar
                      dataKey="cases"
                      name="Registered cases"
                      fill="#0D9488"
                      radius={[4, 4, 0, 0]}
                      onClick={(d) => d?.name && onSelect(d.name)}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : trends.length === 0 ? (
                <div className="empty-intel-state small">
                  <p>Trajectory data unavailable while backend is offline.</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={230}>
                  {trajectoryMode === 'volume' ? (
                    <AreaChart data={trajectoryData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="areaGradientNeon" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#00FF41" stopOpacity={0.38} />
                          <stop offset="95%" stopColor="#00E5FF" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                      <XAxis
                        dataKey="year"
                        stroke="#7C8CA0"
                        fontSize={11}
                        fontFamily="var(--font-mono)"
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        stroke="#7C8CA0"
                        fontSize={11}
                        fontFamily="var(--font-mono)"
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v)}
                      />
                      <ChartTooltip content={<StripeChartTooltip valueFormatter={(v) => fmt(v)} unit="cases" />} />
                      <Area
                        type="monotone"
                        dataKey="cases"
                        name="Registered cases"
                        stroke="#00FF41"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#areaGradientNeon)"
                        animationDuration={700}
                        isAnimationActive={!reducedMotion}
                      />
                    </AreaChart>
                  ) : (
                    <BarChart data={trajectoryData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                      <XAxis
                        dataKey="year"
                        stroke="#7C8CA0"
                        fontSize={11}
                        fontFamily="var(--font-mono)"
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        stroke="#7C8CA0"
                        fontSize={11}
                        fontFamily="var(--font-mono)"
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => `${v}%`}
                      />
                      <ChartTooltip content={<StripeChartTooltip valueFormatter={(v) => `${v}%`} unit="YoY" />} />
                      <Bar
                        dataKey="velocity"
                        name="YoY Growth Rate"
                        fill="#00E5FF"
                        radius={[4, 4, 0, 0]}
                        animationDuration={700}
                        isAnimationActive={!reducedMotion}
                      />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Interactive 3D Geospatial Radar */}
        <div className="command-geospatial-col">
          <div className="geospatial-radar-card v2-card">
            <div className="radar-header-bar">
              <div className="radar-status-pill">
                <span className="radar-status-text">3D CHOROPLETH MAP · ANNUAL SERIES</span>
              </div>
              <span className="radar-hint-text">Click any jurisdiction for dossier</span>
            </div>

            <div className="radar-viewport-stage">
              <Suspense
                fallback={
                  <div className="map-loading-stage">
                    <div className="map-spinner" />
                    <span>Projecting 36 administrative boundaries…</span>
                  </div>
                }
              >
                <IndiaMap3D
                  cases={cases}
                  selected={selected}
                  year={year}
                  dark={dark}
                  onSelect={onSelect}
                  compact
                />
              </Suspense>

              <div className="radar-floating-footer">
                <span>
                  {highestCases != null
                    ? `Peak volume: ${fmt(highestCases)} cases`
                    : 'Peak volume: —'}
                </span>
                <a className="radar-instruction" href="/app/map">
                  Open full 3D cockpit ↗
                </a>
              </div>
            </div>

            <div className="concentration-stat-bar">
              <div className="concentration-icon-box">
                <Activity size={15} />
              </div>
              <div className="concentration-text">
                {top5Share !== null ? (
                  <>
                    <strong>{top5Share}%</strong> of all cybercrime in {year} is concentrated across the top 5 jurisdictions ({fmt(top5Total)} cases).
                  </>
                ) : (
                  'Top-5 concentration unavailable while data is loading.'
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Top 8 High-Volume Jurisdictions Grid (Video 1 numbered cards + Video 2 bars) */}
      <section className="hotspots-section">
        <div className="section-title-row">
          <div>
            <h2 className="section-title">Highest Registration Volume</h2>
            <p className="section-sub">
              Top jurisdictions ranked by registered cases in {year}. Click any card to inspect its dossier.
            </p>
          </div>
          <span className="section-count-badge">
            {hasStates ? `Top ${topJurisdictions.length} of ${states.length}` : 'Data unavailable'}
          </span>
        </div>

        <div className="hotspots-grid">
          {loading && states.length === 0 ? (
            Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="hotspot-skeleton-card">
                <Skeleton height={124} />
              </div>
            ))
          ) : topJurisdictions.length === 0 ? (
            <div className="empty-intel-state">
              <p>Jurisdiction volume data unavailable. Ensure the Spark SQL backend is running.</p>
            </div>
          ) : (
            topJurisdictions.map((state, idx) => {
              const rank = idx + 1;
              const isSelected = selected === state.state_ut;
              const share = totalCases && totalCases > 0 ? ((state.cases / totalCases) * 100).toFixed(1) : '—';
              const barWidth = highestCases && highestCases > 0 ? Math.max(4, (state.cases / highestCases) * 100) : 0;

              return (
                <motion.button
                  type="button"
                  key={state.state_ut}
                  className={`hotspot-tile v2-card ${isSelected ? 'active-tile' : ''}`}
                  whileHover={reducedMotion ? undefined : { y: -3 }}
                  whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                  onClick={() => onSelect(state.state_ut)}
                >
                  <div className="tile-top-row">
                    <div className="tile-rank-group">
                      <span className={`rank-badge ${rank <= 3 ? `rank-${rank}` : ''}`}>
                        {String(rank).padStart(2, '0')}
                      </span>
                      <span className="state-name">{state.state_ut}</span>
                    </div>
                    <span className="category-pill">
                      {state.category === 'Union Territory' ? 'UT' : 'STATE'}
                    </span>
                  </div>

                  <div className="tile-numbers-row">
                    <span className="cases-count tabular-num">{fmt(state.cases)}</span>
                    <span className="share-text">{share}% of India</span>
                  </div>

                  <div className="tile-progress-track">
                    <div className="tile-progress-fill" style={{ width: `${barWidth}%` }} />
                  </div>

                  <div className="tile-action-row">
                    <span className="action-link">Inspect dossier</span>
                    <ChevronRight size={12} className="chevron" />
                  </div>
                </motion.button>
              );
            })
          )}
        </div>
      </section>

      {/* Live Spark SQL Fraud Engine & Big Data Cluster Strip */}
      <section className="overview-spark-band">
        <div className="panel-card">
          <div className="panel-card-header">
            <div className="panel-card-title">
              <ShieldAlert size={15} />
              <span>Algorithmic Fraud Detection Telemetry (Spark SQL)</span>
            </div>
            {onNavigate && (
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => onNavigate('fraud', '/app/fraud')}
              >
                Open Fraud Workbench <ChevronRight size={13} />
              </button>
            )}
          </div>
          {fraudSummary ? (
            <div className="overview-mini-metrics">
              <div>
                <span>Records Scanned</span>
                <strong>{fmt(fraudSummary.summary.total_records_processed)}</strong>
              </div>
              <div>
                <span>Suspicious Flagged</span>
                <strong style={{ color: '#FFB000' }}>
                  {fmt(fraudSummary.summary.suspicious_records_identified)} (
                  {fraudSummary.summary.flag_rate_pct}%)
                </strong>
              </div>
              <div>
                <span>Spark DAG Time</span>
                <strong>{fraudSummary.execution_duration_ms} ms</strong>
              </div>
              <div>
                <span>Dataset Provenance</span>
                <strong>Synthetic Demo (Requires Review)</strong>
              </div>
            </div>
          ) : (
            <p className="muted-caption">Connect to backend to view live Spark SQL fraud metrics.</p>
          )}
        </div>

        <div className="panel-card">
          <div className="panel-card-header">
            <div className="panel-card-title">
              <Cpu size={15} />
              <span>Apache Spark SQL Cluster Views</span>
            </div>
            {onNavigate && (
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => onNavigate('sql', '/app/sql')}
              >
                <Terminal size={12} /> Open SQL Explorer <ChevronRight size={13} />
              </button>
            )}
          </div>
          {telemetry ? (
            <div className="overview-mini-metrics">
              <div>
                <span>Spark Engine</span>
                <strong>Apache Spark {telemetry.spark_version}</strong>
              </div>
              <div>
                <span>Registered Views</span>
                <strong>{telemetry.registered_views.length} Temp Views</strong>
              </div>
              <div>
                <span>Parallelism / Shuffle</span>
                <strong>
                  {telemetry.default_parallelism} cores · {telemetry.shuffle_partitions} parts
                </strong>
              </div>
              <div>
                <span>Catalog Probe</span>
                <strong>{telemetry.total_probe_ms} ms</strong>
              </div>
            </div>
          ) : (
            <p className="muted-caption">Loading live Spark session configuration…</p>
          )}
        </div>
      </section>
    </div>
  );
}
