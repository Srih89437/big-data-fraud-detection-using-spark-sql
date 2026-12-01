// Data Explorer Matrix — Video-2 Interactive Table UI at Full Scale
// Searchable, sortable, keyboard-accessible, with BOM + formula-injection guarded CSV & JSON exports.

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Search,
  CheckCircle2,
  FileSpreadsheet,
  FileCode,
  ExternalLink,
} from 'lucide-react';
import type { MatrixRow, StateRow } from '../lib/types';
import { Skeleton } from './ui';

export interface DataExplorerProps {
  states: StateRow[];
  years: number[];
  year: number;
  loading: boolean;
  onSelect: (name: string) => void;
  history: Map<string, Map<number, number>>;
  matrixRows?: MatrixRow[];
}

type SortKey = 'name' | 'category' | 'cases' | number;
type SortDir = 'asc' | 'desc';
type CategoryFilter = 'all' | 'State' | 'Union Territory' | 'high_volume';

const fmt = (n: number) => n.toLocaleString('en-IN');

function csvSafeCell(v: string | number): string {
  const s = String(v);
  // Protect Excel/Sheets against CSV formula injection
  const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

function toCsv(
  rows: StateRow[],
  years: number[],
  history: Map<string, Map<number, number>>,
): string {
  const header = ['state_ut', 'category', 'active_year_cases', ...years.map(String)];
  const lines = [header.join(',')];
  for (const r of rows) {
    const hist = history.get(r.state_ut);
    const yearVals = years.map((y) => hist?.get(y) ?? '');
    lines.push([r.state_ut, r.category, r.cases, ...yearVals].map(csvSafeCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

function MiniSparkline({ points, color = '#00FF41' }: { points: number[]; color?: string }) {
  if (!points || points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const width = 68;
  const height = 20;
  const coords = points.map((p, idx) => {
    const x = (idx / (points.length - 1)) * (width - 6) + 3;
    const y = height - 3 - ((p - min) / range) * (height - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const pathD = `M ${coords.join(' L ')}`;
  const lastCoord = coords[coords.length - 1].split(',');

  return (
    <svg width={width} height={height} className="inline-sparkline" aria-hidden="true">
      <path d={pathD} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lastCoord[0]} cy={lastCoord[1]} r={2.3} fill={color} />
    </svg>
  );
}

export function DataExplorer({
  states,
  years,
  year,
  loading,
  onSelect,
  history,
  matrixRows,
}: DataExplorerProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('cases');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const counts = useMemo(() => {
    return {
      all: states.length,
      state: states.filter((s) => s.category === 'State').length,
      ut: states.filter((s) => s.category === 'Union Territory').length,
      high: states.filter((s) => s.cases >= 5000).length,
    };
  }, [states]);

  const maxCasesInYear = useMemo(() => {
    let m = 1;
    for (const s of states) if (s.cases > m) m = s.cases;
    return m;
  }, [states]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const numericThreshold = /^>?\s*\d+$/.test(q) ? Number(q.replace(/[^\d]/g, '')) : null;
    let out = states.filter((s) => {
      if (filter === 'State' && s.category !== 'State') return false;
      if (filter === 'Union Territory' && s.category !== 'Union Territory') return false;
      if (filter === 'high_volume' && s.cases < 5000) return false;
      if (q) {
        if (numericThreshold !== null && !Number.isNaN(numericThreshold)) {
          return s.cases >= numericThreshold || String(s.cases).includes(q);
        }
        return s.state_ut.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
      }
      return true;
    });

    out = [...out].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') {
        cmp = a.state_ut.localeCompare(b.state_ut);
      } else if (sortKey === 'category') {
        cmp = a.category.localeCompare(b.category);
      } else if (sortKey === 'cases') {
        cmp = a.cases - b.cases;
      } else if (typeof sortKey === 'number') {
        const valA = history.get(a.state_ut)?.get(sortKey) ?? -1;
        const valB = history.get(b.state_ut)?.get(sortKey) ?? -1;
        cmp = valA - valB;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return out;
  }, [states, query, filter, sortKey, sortDir, history]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMessage(null), 3000);
  };

  const handleDownloadCsv = () => {
    const csvContent = toCsv(rows, years, history);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FraudLens_India_${year}_Matrix.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported CSV for ${rows.length} jurisdictions`);
  };

  const handleDownloadJson = () => {
    const data = rows.map((r) => {
      const hist = history.get(r.state_ut);
      const multiYear: Record<string, number | null> = {};
      for (const y of years) {
        const v = hist?.get(y);
        multiYear[String(y)] = v !== undefined ? v : null;
      }
      return {
        jurisdiction: r.state_ut,
        classification: r.category,
        cases_in_selected_year: r.cases,
        reporting_year: year,
        historical_series: multiYear,
      };
    });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FraudLens_India_${year}_Matrix.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported JSON for ${rows.length} jurisdictions`);
  };

  const sortIcon = (key: SortKey) =>
    sortKey === key ? (
      sortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
    ) : (
      <ArrowUpDown size={11} className="dim-sort-icon" />
    );

  const ariaSort = (key: SortKey): 'ascending' | 'descending' | 'none' =>
    sortKey === key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';

  return (
    <div className="explorer-root-container">
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            className="explorer-toast-pill"
            role="status"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <CheckCircle2 size={15} />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="explorer-header-deck">
        <div className="explorer-header-left">
          <div className="explorer-eyebrow">
            <span className="eyebrow-accent-dot" />
            <span className="eyebrow-title">DATA EXPLORER // SPARK SQL MATRIX</span>
            <span className="eyebrow-slash">/</span>
            <span className="eyebrow-year">CYCLE {year}</span>
          </div>
          <h1 className="explorer-main-headline">
            All 36 Jurisdictions,{' '}
            <span className="headline-gradient-text">Standardized &amp; Audited.</span>
          </h1>
          <p className="explorer-headline-desc">
            Filter, search by state or case volume, sort multi-year columns, and export verified records.
          </p>
        </div>

        <div className="explorer-export-actions">
          <button type="button" className="explorer-action-btn stripe-glow-btn" onClick={handleDownloadCsv}>
            <FileSpreadsheet size={14} />
            <span>Export CSV</span>
          </button>
          <button type="button" className="explorer-action-btn ghost-action-btn" onClick={handleDownloadJson}>
            <FileCode size={14} />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="explorer-toolbar-bar">
        <div className="explorer-search-input-wrap">
          <Search size={15} className="search-icon" />
          <input
            type="text"
            aria-label="Search jurisdictions or minimum case threshold"
            placeholder="Search jurisdiction name or min volume (e.g. Telangana or 5000)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button type="button" className="clear-search-btn" onClick={() => setQuery('')} aria-label="Clear search">
              ✕
            </button>
          )}
        </div>

        <div className="explorer-filter-pills" role="group" aria-label="Jurisdiction filters">
          <button
            type="button"
            className={`filter-chip ${filter === 'all' ? 'active-chip' : ''}`}
            onClick={() => setFilter('all')}
          >
            All ({counts.all})
          </button>
          <button
            type="button"
            className={`filter-chip ${filter === 'State' ? 'active-chip' : ''}`}
            onClick={() => setFilter('State')}
          >
            States ({counts.state})
          </button>
          <button
            type="button"
            className={`filter-chip ${filter === 'Union Territory' ? 'active-chip' : ''}`}
            onClick={() => setFilter('Union Territory')}
          >
            UTs ({counts.ut})
          </button>
          <button
            type="button"
            className={`filter-chip ${filter === 'high_volume' ? 'active-chip' : ''}`}
            onClick={() => setFilter('high_volume')}
          >
            High Volume ≥5,000 ({counts.high})
          </button>
        </div>
      </div>

      {/* Video-2 High-Density Table */}
      <div className="explorer-matrix-card v2-card">
        <div className="matrix-top-status-bar">
          <span className="dash-live-dot">● {states.length > 0 ? 'Live Spark SQL Data' : 'Data Unavailable'}</span>
          <span className="matrix-status-hint">Click any row to open Jurisdiction Dossier</span>
        </div>

        <div className="matrix-table-wrap">
          <table className="matrix-table">
            <thead>
              <tr>
                <th scope="col" className="col-rank">#</th>
                <th scope="col" className="col-jurisdiction" aria-sort={ariaSort('name')}>
                  <button type="button" className="sort-header-btn" onClick={() => toggleSort('name')}>
                    <span>JURISDICTION</span>
                    {sortIcon('name')}
                  </button>
                </th>
                <th scope="col" className="col-category" aria-sort={ariaSort('category')}>
                  <button type="button" className="sort-header-btn" onClick={() => toggleSort('category')}>
                    <span>CATEGORY</span>
                    {sortIcon('category')}
                  </button>
                </th>
                <th scope="col" className="col-active-cases text-right" aria-sort={ariaSort('cases')}>
                  <button type="button" className="sort-header-btn justify-end" onClick={() => toggleSort('cases')}>
                    <span>CASES ({year})</span>
                    {sortIcon('cases')}
                  </button>
                </th>
                <th scope="col" className="col-sparkbar">VOLUME RATIO</th>
                <th scope="col" className="col-trend-sparkline text-center">5-YR TREND</th>
                {years.map((y) => (
                  <th
                    scope="col"
                    key={y}
                    className={`col-hist-year text-right ${year === y ? 'active-col-th' : ''}`}
                    aria-sort={ariaSort(y)}
                  >
                    <button type="button" className="sort-header-btn justify-end" onClick={() => toggleSort(y)}>
                      <span>{y}</span>
                      {sortIcon(y)}
                    </button>
                  </th>
                ))}
                <th scope="col" className="col-action">RISK TIER / VIEW</th>
              </tr>
            </thead>
            <tbody>
              {loading && states.length === 0 ? (
                <tr>
                  <td colSpan={6 + years.length}>
                    <Skeleton height={220} />
                  </td>
                </tr>
              ) : states.length === 0 ? (
                <tr>
                  <td colSpan={6 + years.length} className="empty-table-cell">
                    Dataset unavailable while Spark SQL backend is offline.
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6 + years.length} className="empty-table-cell">
                    No jurisdictions matched "{query}".
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => {
                  const hist = history.get(r.state_ut);
                  const barWidth = Math.max(3, Math.min(100, (r.cases / maxCasesInYear) * 100));
                  const tier =
                    r.cases >= 5000
                      ? { label: 'HIGH', cls: 'status-high' }
                      : r.cases >= 1000
                        ? { label: 'ELEVATED', cls: 'status-medium' }
                        : { label: 'BASELINE', cls: 'status-low' };

                  return (
                    <tr
                      key={r.state_ut}
                      className="matrix-tr"
                      tabIndex={0}
                      onClick={() => onSelect(r.state_ut)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelect(r.state_ut);
                        }
                      }}
                    >
                      <td className="col-rank tabular-num">{idx + 1}</td>
                      <td className="col-jurisdiction">
                        <strong className="jurisdiction-name">{r.state_ut}</strong>
                      </td>
                      <td className="col-category">
                        <span className={`cat-pill ${r.category === 'Union Territory' ? 'cat-ut' : 'cat-state'}`}>
                          {r.category === 'Union Territory' ? 'UT' : 'State'}
                        </span>
                      </td>
                      <td className="col-active-cases text-right">
                        <span className="tabular-num case-count-bold">{fmt(r.cases)}</span>
                      </td>
                      <td className="col-sparkbar">
                        <div className="sparkbar-track">
                          <div
                            className="sparkbar-fill"
                            style={{ width: `${barWidth}%` }}
                            title={`${r.state_ut}: ${fmt(r.cases)} cases`}
                          />
                        </div>
                      </td>
                      <td className="col-trend-sparkline text-center">
                        {(() => {
                          const mRow = matrixRows?.find((m) => m.state_ut === r.state_ut);
                          const pts = mRow?.sparkline || years.map((y) => hist?.get(y) ?? 0);
                          const trendColor = pts[pts.length - 1] >= pts[0] ? '#00FF41' : '#00E5FF';
                          return <MiniSparkline points={pts} color={trendColor} />;
                        })()}
                      </td>
                      {years.map((y) => {
                        const val = hist?.get(y);
                        return (
                          <td
                            key={y}
                            className={`col-hist-year text-right ${year === y ? 'active-col-td' : ''}`}
                          >
                            <span className="tabular-num hist-num">
                              {val !== undefined ? fmt(val) : '—'}
                            </span>
                          </td>
                        );
                      })}
                      <td className="col-action">
                        <div className="table-action-flex">
                          <span className={`status-badge ${tier.cls}`}>{tier.label}</span>
                          <button
                            type="button"
                            className="open-dossier-link"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelect(r.state_ut);
                            }}
                            title={`Open ${r.state_ut} dossier`}
                          >
                            <ExternalLink size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="matrix-footer-deck">
          <span className="footer-records-count">
            {states.length > 0
              ? `Showing ${rows.length} of ${states.length} reporting jurisdictions`
              : 'Showing 0 of 0 — Data unavailable'}
          </span>
          <span className="footer-source-tag">Source: Crime in India, PIB (21 July 2026)</span>
        </div>
      </div>
    </div>
  );
}
