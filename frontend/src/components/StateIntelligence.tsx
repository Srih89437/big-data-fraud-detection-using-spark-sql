// State Intelligence Dossier — FraudLens Unified Cyber UI

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  MapPin,
  Award,
  PieChart,
  Activity,
  ChevronDown,
  Search,
  ExternalLink,
  ShieldCheck,
  TrendingUp,
  FileCheck2,
  RefreshCw,
} from 'lucide-react';
import { fetchStateDetail } from '../lib/api';
import type { OverviewResponse, StateDetailResponse, StateRow, TrendPoint } from '../lib/types';
import { CountUp, Skeleton, TrendPill } from './ui';
import { StripeChartTooltip, InteractiveCard } from './MotionPrimitives';
import { MotionMenu } from './MotionControls';
import { LazyIndiaMap3D as IndiaMap3D } from '../map/lazy';

export interface StateIntelProps {
  selected: string | null;
  year: number;
  years: number[];
  states: StateRow[];
  overview: OverviewResponse | null;
  trends: TrendPoint[];
  loading: boolean;
  dark: boolean;
  onOpenMap: () => void;
  onSelect: (name: string) => void;
}

const fmt = (n: number) => n.toLocaleString('en-IN');

function yearKeys(detail: StateDetailResponse | null): string[] {
  if (!detail) return [];
  return Object.keys(detail)
    .filter((k) => /^\d{4}$/.test(k))
    .sort();
}

export function StateIntelligence({
  selected,
  year,
  states,
  overview,
  loading,
  dark,
  onOpenMap,
  onSelect,
}: StateIntelProps) {
  const [detail, setDetail] = useState<StateDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switcherQuery, setSwitcherQuery] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const switcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSwitcherOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  useEffect(() => {
    if (!selected) {
      setDetail(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setError(null);
    fetchStateDetail(selected)
      .then((d) => {
        if (!cancelled) setDetail(d);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setDetail(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, reloadTick]);

  const sortedStates = useMemo(
    () => [...states].sort((a, b) => b.cases - a.cases),
    [states],
  );
  const caseCounts = useMemo(
    () => new Map(states.map((state) => [state.state_ut, state.cases])),
    [states],
  );

  const ranking = useMemo(() => {
    if (!selected) return null;
    const idx = sortedStates.findIndex((s) => s.state_ut === selected);
    return idx >= 0 ? { rank: idx + 1, of: sortedStates.length } : null;
  }, [sortedStates, selected]);

  const keys = yearKeys(detail);
  const currentYearKey = String(year);
  const currentCases =
    detail && currentYearKey in detail ? Number(detail[currentYearKey]) : null;
  const prevYearKey = String(year - 1);
  const prevCases =
    detail && prevYearKey in detail ? Number(detail[prevYearKey]) : null;

  const nationalTotal = overview?.total_cases ?? null;
  const share =
    currentCases != null && nationalTotal != null && nationalTotal > 0
      ? (currentCases / nationalTotal) * 100
      : null;

  const yoyChange = useMemo(() => {
    if (currentCases == null || prevCases == null || prevCases <= 0) return null;
    return ((currentCases - prevCases) / prevCases) * 100;
  }, [currentCases, prevCases]);

  const series = useMemo(
    () =>
      keys.map((k) => ({
        year: k,
        cases: detail ? Number(detail[k]) : 0,
      })),
    [keys, detail],
  );

  const highestNational = sortedStates[0]?.cases ?? null;
  const nationalAverage =
    nationalTotal != null && nationalTotal > 0 && states.length > 0
      ? Math.round(nationalTotal / states.length)
      : null;
  const ratioToAvg =
    nationalAverage && nationalAverage > 0 && currentCases != null
      ? (currentCases / nationalAverage).toFixed(1)
      : null;

  const insightText =
    currentCases == null || nationalAverage == null
      ? `Detailed comparison figures are unavailable for ${selected ?? 'this jurisdiction'} in ${year}.`
      : currentCases === 0
        ? `No cases registered in ${year}.`
        : `${selected} recorded ${fmt(currentCases)} cases in ${year}, ${
            currentCases < nationalAverage ? 'below' : 'above'
          } the national jurisdiction average of ${fmt(nationalAverage)} cases.`;

  const filteredSwitchList = useMemo(() => {
    if (!switcherQuery.trim()) return sortedStates;
    const q = switcherQuery.toLowerCase();
    return sortedStates.filter((s) => s.state_ut.toLowerCase().includes(q));
  }, [sortedStates, switcherQuery]);

  if (!selected) {
    return (
      <div className="dossier-root-container">
        <div className="empty-intel-state">
          <MapPin size={32} className="empty-intel-icon" />
          <h3>No Jurisdiction Selected</h3>
          <p>
            Choose a State or Union Territory from the 3D Map or Explorer to inspect its longitudinal profile.
          </p>
          <button type="button" className="stripe-glow-btn" onClick={onOpenMap}>
            <span>Open 3D Map</span>
            <ExternalLink size={14} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="dossier-root-container">
      {/* Classification Header */}
      <div className="dossier-jurisdiction-banner">
        <div className="jurisdiction-banner-left">
          <ShieldCheck size={14} className="banner-icon" />
          <span className="banner-classification">STATE DOSSIER // BIG DATA FRAUD DETECTION</span>
        </div>
        <div className="jurisdiction-banner-right">
          <span className="banner-engine">
            {ranking ? `ALL-INDIA RANK #${ranking.rank} OF ${ranking.of}` : 'RANK UNAVAILABLE'}
          </span>
        </div>
      </div>

      {/* Identity Header */}
      <div className="dossier-hero-identity">
        <div className="dossier-identity-left">
          <div className="dossier-eyebrow-row">
            <span className="dossier-status-dot" />
            <span className="dossier-eyebrow-text">JURISDICTION PROFILE</span>
            <span className="dossier-eyebrow-sep">/</span>
            <span className="dossier-year-indicator">CYCLE {year}</span>
          </div>
          <div className="dossier-title-group">
            <h1 className="dossier-main-title">{selected}</h1>
            <span className="dossier-tier-badge">
              {detail?.category === 'Union Territory' ? 'Union Territory' : 'State'}
            </span>
            {ranking && (
              <span className="dossier-national-rank-chip">
                <Award size={14} />
                <span>#{ranking.rank} in India</span>
              </span>
            )}
          </div>
        </div>

        <div className="dossier-identity-right">
          <div className="jurisdiction-switcher-wrap" ref={switcherRef}>
            <button
              type="button"
              className="switcher-trigger-btn"
              onClick={() => setSwitcherOpen(!switcherOpen)}
              aria-expanded={switcherOpen}
            >
              <Search size={14} />
              <span>Switch Jurisdiction</span>
              <ChevronDown size={14} className={`chevron-icon ${switcherOpen ? 'rotate' : ''}`} />
            </button>

            <MotionMenu open={switcherOpen} className="switcher-dropdown-dialog">
              <div className="switcher-search-box">
                <Search size={14} />
                <input
                  type="text"
                  placeholder="Search 36 States & UTs…"
                  value={switcherQuery}
                  onChange={(e) => setSwitcherQuery(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="switcher-scroll-list">
                {filteredSwitchList.length === 0 ? (
                  <div className="switcher-empty-msg">No jurisdictions available.</div>
                ) : (
                  filteredSwitchList.map((s, idx) => (
                    <button
                      type="button"
                      key={s.state_ut}
                      className={`switcher-row-btn ${s.state_ut === selected ? 'active-row' : ''}`}
                      onClick={() => {
                        onSelect(s.state_ut);
                        setSwitcherOpen(false);
                        setSwitcherQuery('');
                      }}
                    >
                      <span className="switcher-rank-tag">#{idx + 1}</span>
                      <span className="switcher-name-label">{s.state_ut}</span>
                      <span className="switcher-cases-count tabular-num">{fmt(s.cases)}</span>
                    </button>
                  ))
                )}
              </div>
            </MotionMenu>
          </div>

          <button type="button" className="ghost-action-btn" onClick={onOpenMap}>
            <MapPin size={15} />
            <span>View on 3D Map</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="error-callout" role="alert">
          <div className="error-content">
            <strong>Could not load dossier for {selected}</strong>
            <p>{error}</p>
          </div>
          <button type="button" className="primary-btn" onClick={() => setReloadTick((t) => t + 1)}>
            <RefreshCw size={13} /> Retry Dossier
          </button>
        </div>
      )}

      {/* 4 Video-2 KPI Cards */}
      <div className="dossier-kpi-quad">
        <InteractiveCard>
          <div className="tactical-dossier-tile highlight-tile">
            <div className="tile-top-bar">
              <span className="tile-label">REGISTERED CASES ({year})</span>
              {yoyChange !== null && <TrendPill value={yoyChange} label={`vs ${year - 1}`} />}
            </div>
            <div className="tile-core-val tabular-num">
              {detailLoading || loading ? (
                <Skeleton height={44} width={160} />
              ) : currentCases != null ? (
                <CountUp value={currentCases} />
              ) : (
                '—'
              )}
            </div>
            <div className="tile-bottom-meta">
              <span>Police-registered FIR count</span>
            </div>
          </div>
        </InteractiveCard>

        <InteractiveCard>
          <div className="tactical-dossier-tile">
            <div className="tile-top-bar">
              <span className="tile-label">NATIONAL SHARE</span>
              <PieChart size={15} className="tile-top-icon" />
            </div>
            <div className="tile-core-val tabular-num">
              {detailLoading || loading ? (
                <Skeleton height={44} width={120} />
              ) : share != null ? (
                `${share.toFixed(1)}%`
              ) : (
                '—'
              )}
            </div>
            <div className="tile-bottom-meta">
              <span>
                {nationalTotal != null ? `Of ${fmt(nationalTotal)} national cases` : 'National total unavailable'}
              </span>
            </div>
          </div>
        </InteractiveCard>

        <InteractiveCard>
          <div className="tactical-dossier-tile">
            <div className="tile-top-bar">
              <span className="tile-label">ALL-INDIA STANDING</span>
              <Award size={15} className="tile-top-icon" />
            </div>
            <div className="tile-core-val tabular-num">
              {ranking ? (
                <span className="rank-display">
                  #{ranking.rank} <small>/ {ranking.of}</small>
                </span>
              ) : (
                '—'
              )}
            </div>
            <div className="tile-bottom-meta">
              <span>
                {ranking && ranking.rank <= 5
                  ? 'Top 5 national volume'
                  : ranking
                    ? `Ranked ${ranking.rank} of ${ranking.of}`
                    : 'Rank unavailable'}
              </span>
            </div>
          </div>
        </InteractiveCard>

        <InteractiveCard>
          <div className="tactical-dossier-tile">
            <div className="tile-top-bar">
              <span className="tile-label">VS. NATIONAL MEAN</span>
              <Activity size={15} className="tile-top-icon" />
            </div>
            <div className="tile-core-val tabular-num">
              {ratioToAvg == null ? '—' : `${ratioToAvg}×`}
            </div>
            <div className="tile-bottom-meta">
              <span>
                {nationalAverage != null ? `Mean: ${fmt(nationalAverage)} cases/region` : 'Mean unavailable'}
              </span>
            </div>
          </div>
        </InteractiveCard>
      </div>

      {/* Deep-Dive Grid */}
      <div className="dossier-deep-grid">
        <div className="dossier-deep-card trajectory-card v2-card">
          <div className="deep-card-header">
            <div className="deep-header-title">
              <TrendingUp size={16} />
              <h3>5-Year Registration Trajectory</h3>
            </div>
            <span className="deep-header-badge">2020–2024</span>
          </div>

          <div className="deep-card-chart-wrap">
            {detailLoading ? (
              <Skeleton height={280} />
            ) : series.length === 0 ? (
              <div className="empty-intel-state small">
                <p>Historical trajectory unavailable.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={series} margin={{ top: 20, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                  <XAxis
                    dataKey="year"
                    tickLine={false}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                    tick={{ fill: '#7C8CA0', fontSize: 12, fontFamily: 'var(--font-mono)' }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#7C8CA0', fontSize: 12, fontFamily: 'var(--font-mono)' }}
                    width={52}
                  />
                  <ChartTooltip content={<StripeChartTooltip unit="cases" />} />
                  <Bar dataKey="cases" name="Registered cases" radius={[6, 6, 0, 0]} animationDuration={800}>
                    {series.map((s) => (
                      <Cell
                        key={s.year}
                        fill={s.year === currentYearKey ? '#00FF41' : '#1E293B'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <section className="dossier-map-section">
            <div className="dossier-map-heading">
              <div>
                <span className="section-kicker">SPATIAL CONTEXT</span>
                <h2>3D Jurisdiction Highlight</h2>
              </div>
              <button type="button" className="ghost-action-btn" onClick={onOpenMap}>
                <MapPin size={14} />
                <span>Open full map</span>
              </button>
            </div>
            <div className="dossier-map-frame">
              <Suspense fallback={<Skeleton height="100%" />}>
                <IndiaMap3D
                  cases={caseCounts}
                  selected={selected}
                  year={year}
                  dark={dark}
                  onSelect={onSelect}
                  compact
                />
              </Suspense>
            </div>
          </section>
        </div>

        <div className="dossier-deep-card barometer-card v2-card">
          <div className="deep-card-header">
            <div className="deep-header-title">
              <FileCheck2 size={16} />
              <h3>Jurisdictional Benchmark Matrix</h3>
            </div>
            <span className="deep-header-badge">VOLUME COMPARISON</span>
          </div>

          <div className="barometer-content">
            <div className="barometer-row">
              <div className="barometer-row-top">
                <span className="barometer-label">This Jurisdiction ({selected})</span>
                <strong className="barometer-val tabular-num">
                  {currentCases != null ? `${fmt(currentCases)} cases` : '—'}
                </strong>
              </div>
              <div className="barometer-track">
                <div
                  className="barometer-fill fill-target"
                  style={{
                    width: `${
                      currentCases != null && highestNational && highestNational > 0
                        ? Math.min(100, (currentCases / highestNational) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            <div className="barometer-row">
              <div className="barometer-row-top">
                <span className="barometer-label">
                  Highest Jurisdiction ({sortedStates[0]?.state_ut ?? '—'})
                </span>
                <strong className="barometer-val tabular-num">
                  {highestNational != null ? `${fmt(highestNational)} cases` : '—'}
                </strong>
              </div>
              <div className="barometer-track">
                <div className="barometer-fill fill-ceiling" style={{ width: highestNational ? '100%' : '0%' }} />
              </div>
            </div>

            <div className="barometer-row">
              <div className="barometer-row-top">
                <span className="barometer-label">National Mean (36 Regions)</span>
                <strong className="barometer-val tabular-num">
                  {nationalAverage != null ? `${fmt(nationalAverage)} cases` : '—'}
                </strong>
              </div>
              <div className="barometer-track">
                <div
                  className="barometer-fill fill-average"
                  style={{
                    width: `${
                      nationalAverage != null && highestNational && highestNational > 0
                        ? Math.min(100, (nationalAverage / highestNational) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            <div className="barometer-context-callout">
              <h4>Statistical Assessment</h4>
              <p>{insightText}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
