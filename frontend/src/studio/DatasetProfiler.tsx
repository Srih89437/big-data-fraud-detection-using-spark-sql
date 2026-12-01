import { MapPin, Hash, Calendar, Type, Cpu, ShieldAlert, AlertTriangle } from 'lucide-react';
import type { DatasetProfile } from './types';

interface DatasetProfilerProps {
  profile: DatasetProfile;
  onScanFraud?: () => void;
}

export function DatasetProfiler({ profile, onScanFraud }: DatasetProfilerProps) {
  const {
    columns,
    row_count,
    distinct_row_count,
    duplicate_row_count,
    column_count,
    filename,
    engine,
    partitions,
    processing_ms,
    fraud_compatibility,
  } = profile;

  const getTypeIcon = (type: string, semantic: string) => {
    if (semantic === 'india_state_ut') return <MapPin size={12} className="type-icon-geo" />;
    if (type === 'numeric') return <Hash size={12} className="type-icon-num" />;
    if (type === 'datetime') return <Calendar size={12} className="type-icon-date" />;
    return <Type size={12} className="type-icon-text" />;
  };

  return (
    <div className="profiler-container">
      {/* Header Summary */}
      <div className="profiler-header">
        <div>
          <h3 className="profiler-title">{filename} · Statistical Schema Profiler</h3>
          <p className="profiler-subtitle">
            Type inference, null ratio checks, unique cardinality, and distribution analysis
          </p>
        </div>
        <div className="profiler-kpis">
          {engine && (
            <div className="profiler-kpi-pill">
              <span>ENGINE</span>
              <strong><Cpu size={12} style={{ display: 'inline', verticalAlign: '-2px' }} /> {engine}</strong>
            </div>
          )}
          <div className="profiler-kpi-pill">
            <span>ROWS</span>
            <strong>{row_count.toLocaleString()}</strong>
          </div>
          {distinct_row_count !== undefined && (
            <div className="profiler-kpi-pill">
              <span>DISTINCT</span>
              <strong>{distinct_row_count.toLocaleString()}</strong>
            </div>
          )}
          {duplicate_row_count !== undefined && (
            <div className="profiler-kpi-pill">
              <span>DUPLICATES</span>
              <strong>{duplicate_row_count.toLocaleString()}</strong>
            </div>
          )}
          <div className="profiler-kpi-pill">
            <span>COLUMNS</span>
            <strong>{column_count}</strong>
          </div>
          {processing_ms !== undefined && (
            <div className="profiler-kpi-pill">
              <span>SPARK TIME</span>
              <strong>{processing_ms} ms ({partitions ?? 1}p)</strong>
            </div>
          )}
        </div>
      </div>

      {fraud_compatibility && (
        <div
          className={`notice-banner ${
            fraud_compatibility.compatible ? 'notice-banner--ok' : 'notice-banner--warn'
          }`}
          style={{ marginBottom: 14, justifyContent: 'space-between' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {fraud_compatibility.compatible ? <ShieldAlert size={16} /> : <AlertTriangle size={16} />}
            <div>
              <strong>
                {fraud_compatibility.compatible
                  ? 'Compatible with Spark SQL Fraud Detection Engine'
                  : 'Not Transaction Fraud Detection Compatible'}
                :
              </strong>{' '}
              {fraud_compatibility.note}
              {fraud_compatibility.supported_rules.length > 0 && (
                <span> · Supported Rules: {fraud_compatibility.supported_rules.join(', ')}</span>
              )}
            </div>
          </div>
          {fraud_compatibility.compatible && onScanFraud && (
            <button type="button" className="btn-primary btn-sm" onClick={onScanFraud}>
              <ShieldAlert size={13} /> Scan in Fraud Engine
            </button>
          )}
        </div>
      )}

      {/* Detailed Columns Table */}
      <div className="profiler-table-wrap">
        <table className="profiler-columns-table">
          <thead>
            <tr>
              <th>Column Name</th>
              <th>Data Type</th>
              <th>Semantic Role</th>
              <th>Nulls</th>
              <th>Unique Values</th>
              <th>Summary Statistics (Min / Mean / Max)</th>
              <th>Sample Data</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((col) => (
              <tr key={col.name}>
                <td>
                  <strong className="col-name-label">{col.name}</strong>
                </td>
                <td>
                  <span className={`type-badge badge-${col.inferred_type}`}>
                    {getTypeIcon(col.inferred_type, col.semantic_type)}
                    <span>{col.inferred_type.toUpperCase()}</span>
                  </span>
                </td>
                <td>
                  <span className={`semantic-badge badge-sem-${col.semantic_type}`}>
                    {col.semantic_type === 'india_state_ut' ? '🇮🇳 JURISDICTION' : col.semantic_type.toUpperCase()}
                  </span>
                </td>
                <td>
                  <div className="null-stat-wrap">
                    <span>
                      {col.null_count} ({col.null_percentage}%)
                    </span>
                    <div className="null-mini-bar">
                      <div
                        className="null-bar-fill"
                        style={{ width: `${Math.min(100, col.null_percentage)}%` }}
                      />
                    </div>
                  </div>
                </td>
                <td>
                  <span className="unique-count-label">
                    {col.unique_count.toLocaleString()}
                    <small>({(col.cardinality_ratio * 100).toFixed(1)}%)</small>
                  </span>
                </td>
                <td>
                  {col.inferred_type === 'numeric' && col.min !== undefined ? (
                    <div className="stats-triple-row">
                      <span>Min: <strong>{col.min.toLocaleString()}</strong></span>
                      <span>Avg: <strong>{col.mean?.toLocaleString()}</strong></span>
                      <span>Max: <strong>{col.max?.toLocaleString()}</strong></span>
                    </div>
                  ) : (
                    <span className="dim-text">—</span>
                  )}
                </td>
                <td>
                  <div className="samples-wrap">
                    {col.sample_values.slice(0, 3).map((val, sIdx) => (
                      <span key={sIdx} className="sample-pill">
                        {String(val)}
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
