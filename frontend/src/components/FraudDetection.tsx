// Spark SQL Fraud & Suspicious-Activity Detection + Investigation Workflow

import { useCallback, useEffect, useMemo, useState } from 'react';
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
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileSearch,
  Filter,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Sliders,
  X,
} from 'lucide-react';
import {
  API_BASE,
  runFraudDetection,
  updateFraudInvestigation,
} from '../lib/api';
import type {
  FraudDetectionConfig,
  FraudDetectionResponse,
  FraudSeverity,
  InvestigationStatus,
  SuspiciousRecord,
} from '../lib/types';
import { Skeleton } from './ui';
import { StripeChartTooltip } from './MotionPrimitives';

export interface FraudDetectionProps {
  initialDatasetId?: string;
}

interface DatasetOption {
  id: string;
  name: string;
  fraud_compatible: boolean;
  row_count: number;
}

const DEFAULT_CONFIG: FraudDetectionConfig = {
  dataset_id: 'transactions.csv',
  z_threshold: 2.8,
  city_z_threshold: 2.4,
  velocity_window_minutes: 20,
  enable_duplicate_check: true,
  enable_structuring_check: true,
  limit: 200,
};

const SEVERITY_COLORS: Record<FraudSeverity, string> = {
  CRITICAL: '#FF3355',
  HIGH: '#FFB000',
  MEDIUM: '#00E5FF',
  LOW: '#00FF41',
};

const STATUS_META: Record<InvestigationStatus, { label: string; color: string }> = {
  OPEN: { label: 'Open Queue', color: '#FFB000' },
  UNDER_REVIEW: { label: 'Under Review', color: '#00E5FF' },
  ESCALATED: { label: 'Escalated', color: '#FF3355' },
  VERIFIED_SUSPICIOUS: { label: 'Verified Suspicious', color: '#00FF41' },
  FALSE_POSITIVE: { label: 'False Positive', color: '#8899A6' },
};

const fmtNum = (n: number | null | undefined) =>
  n !== null && n !== undefined ? Number(n).toLocaleString('en-IN') : '—';

export function FraudDetection({ initialDatasetId }: FraudDetectionProps) {
  const [config, setConfig] = useState<FraudDetectionConfig>({
    ...DEFAULT_CONFIG,
    dataset_id: initialDatasetId || 'transactions.csv',
  });
  const [compatibleDatasets, setCompatibleDatasets] = useState<DatasetOption[]>([]);
  const [data, setData] = useState<FraudDetectionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<FraudSeverity | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<InvestigationStatus | 'ALL'>('ALL');

  const [selectedRecord, setSelectedRecord] = useState<SuspiciousRecord | null>(null);
  const [invStatus, setInvStatus] = useState<InvestigationStatus>('UNDER_REVIEW');
  const [invReviewer, setInvReviewer] = useState('Fraud Analyst');
  const [invNotes, setInvNotes] = useState('');
  const [savingInv, setSavingInv] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // Discover any fraud-compatible uploaded datasets from Dataset Studio
  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/api/custom-datasets`)
      .then((r) => (r.ok ? r.json() : { datasets: [] }))
      .then((res: { datasets?: Array<DatasetOption> }) => {
        if (!alive) return;
        const extras = (res.datasets || []).filter((d) => d.fraud_compatible);
        setCompatibleDatasets(extras);
      })
      .catch(() => {
        /* fallback silently to default demo dataset */
      });
    return () => {
      alive = false;
    };
  }, []);

  const executeScan = useCallback(async (cfg: FraudDetectionConfig) => {
    setLoading(true);
    setError(null);
    try {
      const res = await runFraudDetection(cfg);
      setData(res);
      setSelectedRecord((prev) => {
        if (!prev) return null;
        return res.records.find((r) => r.record_id === prev.record_id) || null;
      });
    } catch (e) {
      setError((e as Error).message || 'Failed to execute Spark SQL fraud detection.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void executeScan(config);
    // Run on mount and when initialDatasetId prop changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDatasetId]);

  const openInspector = (rec: SuspiciousRecord) => {
    setSelectedRecord(rec);
    setInvStatus(rec.investigation_status);
    setInvReviewer(rec.reviewer || 'Fraud Analyst');
    setInvNotes(rec.analyst_notes || '');
    setSaveMessage(null);
  };

  const handleSaveInvestigation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;
    setSavingInv(true);
    setSaveMessage(null);
    try {
      await updateFraudInvestigation(selectedRecord.record_id, {
        status: invStatus,
        notes: invNotes,
        reviewer: invReviewer,
      });
      setSaveMessage(`Saved review status (${invStatus}) for ${selectedRecord.record_id}.`);
      await executeScan(config);
    } catch (err) {
      setSaveMessage(`Error: ${(err as Error).message}`);
    } finally {
      setSavingInv(false);
    }
  };

  const filteredRecords = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.records.filter((r) => {
      if (severityFilter !== 'ALL' && r.severity !== severityFilter) return false;
      if (statusFilter !== 'ALL' && r.investigation_status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.record_id.toLowerCase().includes(q) ||
        r.account_id.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.detection_category.toLowerCase().includes(q) ||
        r.detection_reason.toLowerCase().includes(q)
      );
    });
  }, [data, searchQuery, severityFilter, statusFilter]);

  return (
    <div className="view-container">
      {/* Header Banner */}
      <div className="page-header-row">
        <div>
          <span className="eyebrow-tag">
            <ShieldAlert size={13} /> SPARK SQL WINDOW ANOMALY &amp; SUSPICIOUS ACTIVITY ENGINE
          </span>
          <h1 className="page-title">Fraud Detection &amp; Investigation Workbench</h1>
          <p className="page-subtitle">
            Executes configurable Apache Spark SQL window rules (<code>COUNT OVER</code>,{' '}
            <code>AVG/STDDEV_POP OVER</code>, <code>LAG OVER</code> velocity, and round-value structuring) to flag
            suspicious patterns for human review.
          </p>
        </div>

        <div className="header-actions-row">
          {data && (
            <span className="telemetry-pill telemetry-pill--live">
              <Cpu size={13} />
              <span>{data.engine} · {data.execution_duration_ms} ms</span>
            </span>
          )}
          <button
            type="button"
            className="btn-primary"
            onClick={() => void executeScan(config)}
            disabled={loading}
          >
            <Play size={14} />
            <span>{loading ? 'Scanning in Spark...' : 'Run Spark Detection'}</span>
          </button>
        </div>
      </div>

      {/* Honest Data Provenance & Classification Disclaimer */}
      <div className="notice-banner notice-banner--warn">
        <AlertTriangle size={16} />
        <div>
          <strong>Algorithmic Flagging vs Confirmed Fraud:</strong>{' '}
          {data?.provenance_notice ||
            'Synthetic demonstration transaction dataset without ground-truth fraud labels. Flagged records represent statistical or behavioral anomalies requiring investigator triage — not confirmed fraud.'}
        </div>
      </div>

      {/* Configurable Rule Engine Panel */}
      <section className="panel-card">
        <div className="panel-card-header">
          <div className="panel-card-title">
            <Sliders size={15} />
            <span>Configurable Spark SQL Detection Rules</span>
          </div>
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => {
              setConfig(DEFAULT_CONFIG);
              void executeScan(DEFAULT_CONFIG);
            }}
          >
            <RefreshCw size={12} /> Reset Defaults
          </button>
        </div>

        <div className="fraud-rules-grid">
          <div className="rule-field">
            <label htmlFor="fraud-dataset">Target Dataset</label>
            <select
              id="fraud-dataset"
              value={config.dataset_id || 'transactions.csv'}
              onChange={(e) => setConfig((c) => ({ ...c, dataset_id: e.target.value }))}
            >
              <option value="transactions.csv">transactions.csv (Demo Log · 1,001 rows)</option>
              {compatibleDatasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.row_count} rows · Compatible)
                </option>
              ))}
            </select>
          </div>

          <div className="rule-field">
            <label htmlFor="rule-z">
              Global Z-Score Threshold: <strong>{config.z_threshold.toFixed(1)}</strong>
            </label>
            <input
              id="rule-z"
              type="range"
              min="1.5"
              max="5.0"
              step="0.1"
              value={config.z_threshold}
              onChange={(e) => setConfig((c) => ({ ...c, z_threshold: Number(e.target.value) }))}
            />
          </div>

          <div className="rule-field">
            <label htmlFor="rule-city-z">
              City Z-Score Threshold: <strong>{config.city_z_threshold.toFixed(1)}</strong>
            </label>
            <input
              id="rule-city-z"
              type="range"
              min="1.5"
              max="5.0"
              step="0.1"
              value={config.city_z_threshold}
              onChange={(e) => setConfig((c) => ({ ...c, city_z_threshold: Number(e.target.value) }))}
            />
          </div>

          <div className="rule-field">
            <label htmlFor="rule-vel">
              Velocity Burst Window: <strong>{config.velocity_window_minutes} min</strong>
            </label>
            <input
              id="rule-vel"
              type="range"
              min="5"
              max="60"
              step="5"
              value={config.velocity_window_minutes}
              onChange={(e) =>
                setConfig((c) => ({ ...c, velocity_window_minutes: Number(e.target.value) }))
              }
            />
          </div>

          <div className="rule-toggles">
            <label className="checkbox-pill">
              <input
                type="checkbox"
                checked={config.enable_duplicate_check}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, enable_duplicate_check: e.target.checked }))
                }
              />
              <span>Duplicate Transaction ID</span>
            </label>

            <label className="checkbox-pill">
              <input
                type="checkbox"
                checked={config.enable_structuring_check}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, enable_structuring_check: e.target.checked }))
                }
              />
              <span>Round Structuring (&ge; 50,000)</span>
            </label>
          </div>
        </div>
      </section>

      {error && (
        <div className="notice-banner notice-banner--error">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Strip */}
      {loading && !data ? (
        <div className="kpi-grid">
          <Skeleton className="kpi-skeleton" />
          <Skeleton className="kpi-skeleton" />
          <Skeleton className="kpi-skeleton" />
          <Skeleton className="kpi-skeleton" />
        </div>
      ) : data ? (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">RECORDS PROCESSED</span>
              <span className="kpi-value">{fmtNum(data.summary.total_records_processed)}</span>
              <span className="kpi-meta">{data.dataset}</span>
            </div>

            <div className="kpi-card kpi-card--alert">
              <span className="kpi-label">SUSPICIOUS FLAGGED</span>
              <span className="kpi-value">{fmtNum(data.summary.suspicious_records_identified)}</span>
              <span className="kpi-meta">{data.summary.flag_rate_pct}% of scanned records</span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">TOTAL FLAGGED AMOUNT</span>
              <span className="kpi-value">{fmtNum(data.summary.total_flagged_amount)}</span>
              <span className="kpi-meta">
                Global avg {fmtNum(data.summary.avg_amount)} · Max {fmtNum(data.summary.max_amount)}
              </span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">SPARK EXECUTION</span>
              <span className="kpi-value">{data.execution_duration_ms} ms</span>
              <span className="kpi-meta">
                {data.summary.partitions} partitions · Window SQL DAG
              </span>
            </div>
          </div>

          {/* Investigation Queue Status Chips */}
          <div className="status-filter-strip">
            <button
              type="button"
              className={`filter-pill ${statusFilter === 'ALL' ? 'is-active' : ''}`}
              onClick={() => setStatusFilter('ALL')}
            >
              All Flagged ({data.records.length})
            </button>
            {(Object.keys(STATUS_META) as InvestigationStatus[]).map((st) => (
              <button
                key={st}
                type="button"
                className={`filter-pill ${statusFilter === st ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                <span className="dot" style={{ backgroundColor: STATUS_META[st].color }} />
                {STATUS_META[st].label} ({data.summary.investigation_counts?.[st] ?? 0})
              </button>
            ))}
          </div>

          {/* Charts Row */}
          <div className="charts-two-col">
            <section className="chart-card">
              <div className="chart-card-head">
                <div>
                  <h3>Detection Category Distribution</h3>
                  <p>Classification derived directly from triggered Spark SQL anomaly rules</p>
                </div>
              </div>
              <div className="chart-body" style={{ height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.by_category}
                    layout="vertical"
                    margin={{ top: 8, right: 20, left: 10, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis type="number" stroke="#6E7681" fontSize={11} />
                    <YAxis
                      type="category"
                      dataKey="category"
                      width={190}
                      stroke="#A0AAB4"
                      fontSize={11}
                    />
                    <ChartTooltip content={<StripeChartTooltip />} />
                    <Bar dataKey="count" name="Flagged Records" radius={[0, 4, 4, 0]}>
                      {data.by_category.map((_, idx) => (
                        <Cell
                          key={idx}
                          fill={idx === 0 ? '#FF3355' : idx === 1 ? '#FFB000' : '#00E5FF'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="chart-card">
              <div className="chart-card-head">
                <div>
                  <h3>Suspicious Concentration by City / Hub</h3>
                  <p>Partitioned transaction hubs ordered by anomaly count</p>
                </div>
              </div>
              <div className="chart-body" style={{ height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.by_city} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="city" stroke="#A0AAB4" fontSize={11} />
                    <YAxis stroke="#6E7681" fontSize={11} />
                    <ChartTooltip content={<StripeChartTooltip />} />
                    <Bar
                      dataKey="suspicious_count"
                      name="Suspicious Records"
                      fill="#00FF41"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Suspicious Records Table + Side Inspector */}
          <div className={`fraud-workspace ${selectedRecord ? 'has-drawer' : ''}`}>
            <section className="panel-card">
              <div className="panel-card-header">
                <div className="panel-card-title">
                  <FileSearch size={15} />
                  <span>Flagged Suspicious Records ({filteredRecords.length})</span>
                </div>
                <div className="table-controls-inline">
                  <div className="search-input-wrap">
                    <Search size={14} />
                    <input
                      type="text"
                      placeholder="Filter ID, account, city, reason..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  <div className="select-with-icon">
                    <Filter size={13} />
                    <select
                      aria-label="Filter by severity"
                      value={severityFilter}
                      onChange={(e) =>
                        setSeverityFilter(e.target.value as FraudSeverity | 'ALL')
                      }
                    >
                      <option value="ALL">All Severities</option>
                      <option value="CRITICAL">CRITICAL</option>
                      <option value="HIGH">HIGH</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="LOW">LOW</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Record ID</th>
                      <th>Account</th>
                      <th>City</th>
                      <th>Amount</th>
                      <th>Risk</th>
                      <th>Severity</th>
                      <th>Detection Category</th>
                      <th>Explainable Reason</th>
                      <th>Investigation Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="empty-table-cell">
                          No records match your current rule thresholds or filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredRecords.map((rec) => {
                        const isSelected = selectedRecord?.record_id === rec.record_id;
                        const stMeta = STATUS_META[rec.investigation_status];
                        return (
                          <tr
                            key={rec.record_id}
                            className={`clickable-row ${isSelected ? 'is-selected' : ''}`}
                            onClick={() => openInspector(rec)}
                          >
                            <td className="mono-cell">{rec.record_id}</td>
                            <td className="mono-cell">{rec.account_id}</td>
                            <td>{rec.city}</td>
                            <td className="mono-cell">{fmtNum(rec.amount)}</td>
                            <td className="mono-cell">{rec.risk_score}</td>
                            <td>
                              <span
                                className="severity-badge"
                                style={{
                                  borderColor: SEVERITY_COLORS[rec.severity],
                                  color: SEVERITY_COLORS[rec.severity],
                                }}
                              >
                                {rec.severity}
                              </span>
                            </td>
                            <td>{rec.detection_category}</td>
                            <td className="reason-cell">{rec.detection_reason}</td>
                            <td>
                              <span
                                className="status-badge"
                                style={{
                                  borderColor: stMeta.color,
                                  color: stMeta.color,
                                }}
                              >
                                {stMeta.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Record-Level Investigation & False-Positive Drawer */}
            {selectedRecord && (
              <aside className="panel-card investigation-drawer">
                <div className="panel-card-header">
                  <div className="panel-card-title">
                    <ShieldAlert size={15} />
                    <span>Investigation: {selectedRecord.record_id}</span>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    aria-label="Close inspector"
                    onClick={() => setSelectedRecord(null)}
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="drawer-classification-note">
                  {selectedRecord.classification_label_type} · Detected{' '}
                  {selectedRecord.detected_at}
                </div>

                <div className="evidence-grid">
                  <div>
                    <span>Transaction ID</span>
                    <strong>{selectedRecord.transaction_id}</strong>
                  </div>
                  <div>
                    <span>Account ID</span>
                    <strong>{selectedRecord.account_id}</strong>
                  </div>
                  <div>
                    <span>Amount</span>
                    <strong>{fmtNum(selectedRecord.amount)}</strong>
                  </div>
                  <div>
                    <span>Jurisdiction / City</span>
                    <strong>{selectedRecord.city}</strong>
                  </div>
                  <div>
                    <span>Global Z-Score</span>
                    <strong>
                      {selectedRecord.global_z_score} (avg {fmtNum(selectedRecord.global_avg)})
                    </strong>
                  </div>
                  <div>
                    <span>City Z-Score</span>
                    <strong>
                      {selectedRecord.city_z_score} (avg {fmtNum(selectedRecord.city_avg)})
                    </strong>
                  </div>
                  <div>
                    <span>Duplicate ID Count</span>
                    <strong>{selectedRecord.id_count}</strong>
                  </div>
                  <div>
                    <span>Minutes Since Prior Tx</span>
                    <strong>
                      {selectedRecord.minutes_since_prev !== null
                        ? `${selectedRecord.minutes_since_prev} min`
                        : 'First in window'}
                    </strong>
                  </div>
                </div>

                <div className="evidence-reason-box">
                  <span className="evidence-label">SPARK SQL TRIGGERED REASON</span>
                  <p>{selectedRecord.detection_reason}</p>
                </div>

                <form className="investigation-form" onSubmit={handleSaveInvestigation}>
                  <label>
                    Investigation Status
                    <select
                      value={invStatus}
                      onChange={(e) => setInvStatus(e.target.value as InvestigationStatus)}
                    >
                      <option value="OPEN">OPEN — Pending Triage</option>
                      <option value="UNDER_REVIEW">UNDER_REVIEW — Active Investigation</option>
                      <option value="ESCALATED">ESCALATED — Priority Referral</option>
                      <option value="VERIFIED_SUSPICIOUS">
                        VERIFIED_SUSPICIOUS — Confirmed Anomaly
                      </option>
                      <option value="FALSE_POSITIVE">
                        FALSE_POSITIVE — Benign Activity Dismissed
                      </option>
                    </select>
                  </label>

                  <label>
                    Analyst / Reviewer Name
                    <input
                      type="text"
                      value={invReviewer}
                      onChange={(e) => setInvReviewer(e.target.value)}
                      maxLength={80}
                    />
                  </label>

                  <label>
                    Supporting Review Notes
                    <textarea
                      rows={3}
                      placeholder="Record rationale, account context, or false-positive explanation..."
                      value={invNotes}
                      onChange={(e) => setInvNotes(e.target.value)}
                      maxLength={1000}
                    />
                  </label>

                  <button type="submit" className="btn-primary" disabled={savingInv}>
                    <CheckCircle2 size={14} />
                    <span>{savingInv ? 'Saving...' : 'Save Review Decision'}</span>
                  </button>

                  {saveMessage && <p className="save-feedback">{saveMessage}</p>}
                </form>
              </aside>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
