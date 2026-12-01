// National Analytics & Jurisdictional Stratification — FraudLens Unified Cyber UI

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  TrendingUp,
  PieChart as PieIcon,
  BarChart2,
  Layers,
  Shield,
  AlertTriangle,
  Cpu,
} from 'lucide-react';
import {
  fetchCrimeHeadAnalytics,
  fetchJurisdictionIntelligence,
} from '../lib/api';
import type {
  CrimeHeadAnalyticsResponse,
  JurisdictionIntelligenceResponse,
  OverviewResponse,
  StateRow,
  TrendPoint,
} from '../lib/types';
import { Skeleton } from './ui';
import { StripeChartTooltip } from './MotionPrimitives';

export interface NationalAnalyticsProps {
  year: number;
  years: number[];
  states: StateRow[];
  trends: TrendPoint[];
  overview: OverviewResponse | null;
  loading: boolean;
  onSelect: (name: string) => void;
  onYearChange: (y: number) => void;
}

const fmt = (n: number) => n.toLocaleString('en-IN');

export function NationalAnalytics({
  year,
  years,
  states,
  trends,
  overview,
  loading,
  onSelect,
  onYearChange,
}: NationalAnalyticsProps) {
  const [crimeHeadYear, setCrimeHeadYear] = useState<number | 'all'>('all');
  const [crimeHeads, setCrimeHeads] = useState<CrimeHeadAnalyticsResponse | null>(null);
  const [jurisdictionIntel, setJurisdictionIntel] =
    useState<JurisdictionIntelligenceResponse | null>(null);

  useEffect(() => {
    let alive = true;
    fetchCrimeHeadAnalytics(crimeHeadYear === 'all' ? undefined : crimeHeadYear)
      .then((res) => {
        if (alive) setCrimeHeads(res);
      })
      .catch(() => {
        if (alive) setCrimeHeads(null);
      });
    return () => {
      alive = false;
    };
  }, [crimeHeadYear]);

  useEffect(() => {
    let alive = true;
    fetchJurisdictionIntelligence(year)
      .then((res) => {
        if (alive) setJurisdictionIntel(res);
      })
      .catch(() => {
        if (alive) setJurisdictionIntel(null);
      });
    return () => {
      alive = false;
    };
  }, [year]);

  const byCategory = useMemo(() => {
    const s = states.filter((x) => x.category === 'State').reduce((a, b) => a + b.cases, 0);
    const u = states.filter((x) => x.category === 'Union Territory').reduce((a, b) => a + b.cases, 0);
    return [
      { name: 'States (28)', value: s, count: states.filter((x) => x.category === 'State').length },
      { name: 'Union Territories (8)', value: u, count: states.filter((x) => x.category === 'Union Territory').length },
    ];
  }, [states]);

  const sorted = useMemo(
    () => [...states].sort((a, b) => b.cases - a.cases),
    [states],
  );

  const top15 = useMemo(() => sorted.slice(0, 15), [sorted]);

  const distribution = useMemo(() => {
    const bands = [
      { num: '01', label: '0 cases', min: 0, max: 0, desc: 'No cases registered' },
      { num: '02', label: '1–99', min: 1, max: 99, desc: 'Baseline volume' },
      { num: '03', label: '100–499', min: 100, max: 499, desc: 'Moderate volume' },
      { num: '04', label: '500–1,999', min: 500, max: 1999, desc: 'Elevated volume' },
      { num: '05', label: '2,000–9,999', min: 2000, max: 9999, desc: 'High volume' },
      { num: '06', label: '10,000+', min: 10000, max: Infinity, desc: 'Extreme concentration' },
    ];
    return bands.map((b) => ({
      ...b,
      jurisdictions: states.length ? states.filter((s) => s.cases >= b.min && s.cases <= b.max).length : null,
    }));
  }, [states]);

  const yearTotals = useMemo(
    () => trends.map((t) => ({ year: String(t.year), cases: t.cases })),
    [trends],
  );

  const totalCases = overview?.total_cases ?? null;
  const statesTotal = byCategory[0]?.value ?? 0;
  const utTotal = byCategory[1]?.value ?? 0;
  const statesPct = totalCases && totalCases > 0 ? ((statesTotal / totalCases) * 100).toFixed(1) : '—';
  const utPct = totalCases && totalCases > 0 ? ((utTotal / totalCases) * 100).toFixed(1) : '—';

  if (loading && states.length === 0) {
    return (
      <div className="analytics-root-container">
        <Skeleton height={420} className="analytics-skeleton" />
      </div>
    );
  }

  return (
    <div className="analytics-root-container">
      {/* Header Command Bar */}
      <div className="analytics-header-deck">
        <div className="analytics-header-left">
          <div className="analytics-eyebrow">
            <span className="eyebrow-accent-dot" />
            <span className="eyebrow-title">NATIONAL ANALYTICS // SPARK SQL</span>
            <span className="eyebrow-slash">/</span>
            <span className="eyebrow-year">CYCLE {year}</span>
          </div>
          <h1 className="analytics-main-headline">
            Jurisdictional Comparison &amp; Stratification
          </h1>
          <p className="analytics-headline-desc">
            Compare registered case distributions across 28 States and 8 Union Territories from 2020 to 2024.
          </p>
        </div>

        {/* Year Pill Scrubber */}
        <div className="analytics-year-scrubber">
          <span className="scrubber-label">REPORTING CYCLE</span>
          <div className="scrubber-pill-row">
            {years.map((y) => {
              const isActive = year === y;
              return (
                <button
                  type="button"
                  key={y}
                  className={`scrubber-btn ${isActive ? 'active-scrubber-btn' : ''}`}
                  onClick={() => onYearChange(y)}
                >
                  {isActive && (
                    <motion.div
                      className="scrubber-active-pill"
                      layoutId="analyticsYearIndicator"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    />
                  )}
                  <span className="scrubber-text">{y}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 1: 5-Year Line + State vs UT Distribution */}
      <div className="analytics-twin-grid">
        <div className="analytics-card trajectory-card v2-card">
          <div className="analytics-card-header">
            <div className="card-header-title">
              <TrendingUp size={16} />
              <h3>All-India Longitudinal Trend (2020–2024)</h3>
            </div>
            <span className="card-header-badge">5-YR TRAJECTORY</span>
          </div>
          <div className="card-chart-area">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={yearTotals} margin={{ top: 14, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="year"
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  tick={{ fill: '#7C8CA0', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#7C8CA0', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                  tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                  width={46}
                />
                <ChartTooltip content={<StripeChartTooltip unit="cases" />} />
                <Line
                  type="monotone"
                  dataKey="cases"
                  name="Registered cases"
                  stroke="#00FF41"
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#00FF41', stroke: '#0a0a0a', strokeWidth: 2 }}
                  activeDot={{ r: 7, fill: '#00E5FF', stroke: '#0a0a0a', strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="card-footer-meta">
            <span>Aggregated across all 36 Indian States and Union Territories.</span>
          </div>
        </div>

        <div className="analytics-card category-split-card constitutional-split-card v2-card">
          <div className="analytics-card-header">
            <div className="card-header-title">
              <PieIcon size={16} />
              <h3>States vs. Union Territories ({year})</h3>
            </div>
            <span className="card-header-badge">CATEGORY SPLIT</span>
          </div>

          <div className="constitutional-donut-content category-donut-content">
            <div className="donut-canvas-wrap">
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={byCategory}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={58}
                    outerRadius={84}
                    paddingAngle={4}
                  >
                    <Cell fill="#00FF41" />
                    <Cell fill="#00E5FF" />
                  </Pie>
                  <ChartTooltip content={<StripeChartTooltip unit="cases" />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="donut-center-anchor">
                <span className="anchor-number tabular-num">
                  {totalCases != null ? fmt(totalCases) : '—'}
                </span>
                <span className="anchor-label">NATIONAL TOTAL</span>
              </div>
            </div>

            <div className="jurisdiction-stats-column">
              <div className="split-metric-tile">
                <div className="split-metric-header">
                  <span className="split-color-dot dot-states" />
                  <strong>28 States</strong>
                </div>
                <div className="split-metric-body">
                  <span className="split-number tabular-num">{overview ? fmt(statesTotal) : '—'}</span>
                  <span className="split-pct">{statesPct}% of India</span>
                </div>
              </div>

              <div className="split-metric-tile">
                <div className="split-metric-header">
                  <span className="split-color-dot dot-uts" />
                  <strong>8 Union Territories</strong>
                </div>
                <div className="split-metric-body">
                  <span className="split-number tabular-num">{overview ? fmt(utTotal) : '—'}</span>
                  <span className="split-pct">{utPct}% of India</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Top 15 Ranked Jurisdictions Bar Chart */}
      <div className="analytics-card pareto-top15-card v2-card">
        <div className="analytics-card-header">
          <div className="card-header-title">
            <BarChart2 size={16} />
            <h3>Top 15 Jurisdictions by Registered Cases ({year})</h3>
          </div>
          <span className="card-header-badge">CLICK ANY BAR FOR DOSSIER</span>
        </div>

        <div className="pareto-chart-canvas">
          <ResponsiveContainer width="100%" height={320}>
            <BarChart
              data={top15}
              margin={{ top: 16, right: 20, left: 20, bottom: 54 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
              <XAxis
                dataKey="state_ut"
                angle={-38}
                textAnchor="end"
                interval={0}
                tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                stroke="rgba(255,255,255,0.1)"
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#7C8CA0', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                width={42}
              />
              <ChartTooltip content={<StripeChartTooltip unit="cases" />} />
              <Bar
                dataKey="cases"
                name="Registered Cases"
                radius={[5, 5, 0, 0]}
                onClick={(data) => {
                  if (data?.state_ut) onSelect(data.state_ut);
                }}
                className="clickable-bar"
              >
                {top15.map((_, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={index === 0 ? '#00FF41' : index < 4 ? '#10B981' : '#00E5FF'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Row 3: Case Volume Stratification Matrix (Video 1 numbered cards) */}
      <div className="analytics-card distribution-card v2-card">
        <div className="analytics-card-header">
          <div className="card-header-title">
            <Layers size={16} />
            <h3>Volume Stratification Tiers ({year})</h3>
          </div>
          <span className="card-header-badge">6 DISTRIBUTION BANDS</span>
        </div>

        <div className="distribution-band-grid">
          {distribution.map((d) => (
            <div key={d.label} className="distribution-band-cell">
              <div className="band-top-row">
                <span className="feature-num small-num">{d.num}</span>
                <span className="band-range-title">{d.label}</span>
              </div>
              <div className="band-count-display">
                <span className="count-val tabular-num">
                  {d.jurisdictions !== null ? d.jurisdictions : '—'}
                </span>
                <span className="count-unit">Regions</span>
              </div>
              <span className="band-description">{d.desc}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Row 4: Official Table 9A Crime Head & Fraud Domain Classification */}
      <div className="analytics-two-col">
        <div className="analytics-card v2-card">
          <div className="analytics-card-header">
            <div className="card-header-title">
              <Shield size={16} />
              <h3>Cybercrime Fraud Domain Classification (Table 9A)</h3>
            </div>
            <div className="header-mini-controls">
              <select
                aria-label="Filter Crime Heads by year"
                value={crimeHeadYear === 'all' ? 'all' : String(crimeHeadYear)}
                onChange={(e) =>
                  setCrimeHeadYear(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
              >
                <option value="all">All Table 9A Years</option>
                {(crimeHeads?.available_years || []).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              {crimeHeads && (
                <span className="card-header-badge">
                  SPARK SQL · {crimeHeads.execution_duration_ms} ms
                </span>
              )}
            </div>
          </div>

          {!crimeHeads ? (
            <Skeleton height={220} />
          ) : (
            <div style={{ height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={crimeHeads.by_fraud_domain}
                  layout="vertical"
                  margin={{ top: 8, right: 20, left: 10, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis type="number" stroke="#6E7681" fontSize={11} />
                  <YAxis
                    type="category"
                    dataKey="fraud_domain"
                    width={215}
                    stroke="#A0AAB4"
                    fontSize={11}
                  />
                  <ChartTooltip content={<StripeChartTooltip unit="cases" />} />
                  <Bar dataKey="total_cases" name="Registered Cases" radius={[0, 4, 4, 0]}>
                    {crimeHeads.by_fraud_domain.map((_, idx) => (
                      <Cell
                        key={idx}
                        fill={idx === 0 ? '#00FF41' : idx === 1 ? '#00E5FF' : '#FFB000'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="analytics-card v2-card">
          <div className="analytics-card-header">
            <div className="card-header-title">
              <TrendingUp size={16} />
              <h3>Top Cyber Motives &amp; Statutory Crime Heads</h3>
            </div>
            <span className="card-header-badge">INDIA_CYBER_CRIMES.CSV</span>
          </div>
          {!crimeHeads ? (
            <Skeleton height={220} />
          ) : (
            <div className="table-scroll" style={{ maxHeight: 260 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Crime Head / Motive</th>
                    <th>Domain</th>
                    <th>Cases</th>
                  </tr>
                </thead>
                <tbody>
                  {crimeHeads.top_crime_heads.slice(0, 10).map((row) => (
                    <tr key={row.crime_head}>
                      <td>{row.crime_head}</td>
                      <td>
                        <span className="status-badge">{row.fraud_domain}</span>
                      </td>
                      <td className="mono-cell">{fmt(row.total_cases)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Row 5: Law Enforcement Decision-Support Jurisdiction Prioritization (Spark SQL Join) */}
      <div className="analytics-card v2-card">
        <div className="analytics-card-header">
          <div className="card-header-title">
            <Cpu size={16} />
            <h3>Law Enforcement Decision-Support: Jurisdiction Load &amp; Risk Prioritization ({year})</h3>
          </div>
          {jurisdictionIntel && (
            <span className="card-header-badge">
              JOIN · {jurisdictionIntel.execution_duration_ms} ms
            </span>
          )}
        </div>

        <div className="notice-banner notice-banner--warn" style={{ marginBottom: 14 }}>
          <AlertTriangle size={15} />
          <span>
            {jurisdictionIntel?.disclaimer ||
              'Analytical decision-support prioritization only (not an official law-enforcement dispatch system). Case counts are official PIB/Crime in India figures; infrastructure capacity columns come from seeded demonstration metrics.'}
          </span>
        </div>

        {!jurisdictionIntel ? (
          <Skeleton height={260} />
        ) : (
          <div className="table-scroll" style={{ maxHeight: 380 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>State / UT</th>
                  <th>Cases ({year})</th>
                  <th>YoY %</th>
                  <th>Cyber Stations (Demo)</th>
                  <th>Cases / Station</th>
                  <th>Priority Tier</th>
                  <th>Rationale</th>
                </tr>
              </thead>
              <tbody>
                {jurisdictionIntel.jurisdictions.slice(0, 18).map((j) => (
                  <tr
                    key={j.state_ut}
                    className="clickable-row"
                    onClick={() => onSelect(j.state_ut)}
                  >
                    <td className="mono-cell">#{j.national_rank}</td>
                    <td><strong>{j.state_ut}</strong></td>
                    <td className="mono-cell">{fmt(j.cases)}</td>
                    <td className="mono-cell">
                      {j.yoy_pct !== null ? `${j.yoy_pct > 0 ? '+' : ''}${j.yoy_pct}%` : '—'}
                    </td>
                    <td className="mono-cell">{j.cyber_police_stations ?? '—'}</td>
                    <td className="mono-cell">{j.cases_per_station ?? '—'}</td>
                    <td>
                      <span
                        className={`priority-pill priority-pill--${j.priority_tier}`}
                      >
                        {j.priority_tier.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td>{j.priority_reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
