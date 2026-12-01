// Interactive Read-Only Spark SQL Query Explorer

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Cpu,
  Database,
  Download,
  Play,
  Terminal,
  Trash2,
} from 'lucide-react';
import { executeSparkSql, fetchSqlCatalog } from '../lib/api';
import type { SqlCatalogResponse, SqlExecuteResponse, SqlSampleQuery } from '../lib/types';
import { Skeleton } from './ui';

function csvSafeCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

export function SparkSqlExplorer() {
  const [catalog, setCatalog] = useState<SqlCatalogResponse | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);

  const [query, setQuery] = useState<string>(
    "SELECT national_rank AS rank, state_ut, category, cases, prev_year_cases, yoy_pct, national_share_pct\nFROM state_crime_long\nWHERE year = 2024\nORDER BY national_rank ASC\nLIMIT 20"
  );
  const [limit, setLimit] = useState<number>(200);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SqlExecuteResponse | null>(null);
  const [execError, setExecError] = useState<string | null>(null);

  const runQuery = useCallback(async (sqlText: string, rowLimit: number) => {
    if (!sqlText.trim()) {
      setExecError('Enter a read-only SELECT or WITH CTE Spark SQL query.');
      return;
    }
    setRunning(true);
    setExecError(null);
    try {
      const res = await executeSparkSql(sqlText, rowLimit);
      setResult(res);
    } catch (e) {
      setResult(null);
      setExecError((e as Error).message || 'Spark SQL execution failed.');
    } finally {
      setRunning(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    fetchSqlCatalog()
      .then((cat) => {
        if (!alive) return;
        setCatalog(cat);
        if (cat.tables.length > 0) setSelectedTable(cat.tables[0].name);
        if (cat.samples.length > 0) {
          setQuery(cat.samples[0].sql);
          void runQuery(cat.samples[0].sql, 200);
        }
      })
      .catch((e: Error) => {
        if (alive) setCatalogError(e.message || 'Unable to load Spark SQL catalog.');
      });
    return () => {
      alive = false;
    };
  }, [runQuery]);

  const handleLoadSample = (sample: SqlSampleQuery) => {
    setQuery(sample.sql);
    void runQuery(sample.sql, limit);
  };

  const handleExportCsv = () => {
    if (!result || result.columns.length === 0) return;
    const lines = [result.columns.join(',')];
    for (const row of result.rows) {
      lines.push(result.columns.map((c) => csvSafeCell(row[c])).join(','));
    }
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spark-sql-result-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeTableMeta = catalog?.tables.find((t) => t.name === selectedTable) || null;

  return (
    <div className="view-container">
      <div className="page-header-row">
        <div>
          <span className="eyebrow-tag">
            <Terminal size={13} /> INTERACTIVE READ-ONLY APACHE SPARK SQL CONSOLE
          </span>
          <h1 className="page-title">Spark SQL Query Explorer</h1>
          <p className="page-subtitle">
            Execute live <code>SELECT</code> and <code>WITH</code> CTE queries against registered Apache Spark
            temporary views (official PIB/NCRB cybercrime tables, transaction anomalies, and infrastructure joins).
          </p>
        </div>

        <div className="header-actions-row">
          <span className="telemetry-pill telemetry-pill--live">
            <Cpu size={13} />
            <span>{catalog?.engine || 'Apache Spark SQL'} · Read-Only Guard Active</span>
          </span>
        </div>
      </div>

      {catalogError && (
        <div className="notice-banner notice-banner--error">
          <AlertCircle size={16} />
          <span>{catalogError}</span>
        </div>
      )}

      {/* Curated Academic Sample Queries */}
      <section className="panel-card">
        <div className="panel-card-header">
          <div className="panel-card-title">
            <Code2 size={15} />
            <span>Demonstrable Spark SQL Sample Queries</span>
          </div>
          <span className="muted-caption">Click any sample to load and execute inside Spark</span>
        </div>
        {!catalog ? (
          <Skeleton height={64} />
        ) : (
          <div className="sql-samples-grid">
            {catalog.samples.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`sql-sample-card ${query.trim() === s.sql.trim() ? 'is-active' : ''}`}
                onClick={() => handleLoadSample(s)}
              >
                <span className="sample-cat">{s.category}</span>
                <strong>{s.title}</strong>
                <span className="sample-desc">{s.description}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="sql-workbench-grid">
        {/* Registered Spark SQL Views & Schemas */}
        <aside className="panel-card sql-catalog-pane">
          <div className="panel-card-header">
            <div className="panel-card-title">
              <Database size={15} />
              <span>Registered Views ({catalog?.tables.length ?? 0})</span>
            </div>
          </div>

          <div className="sql-table-list">
            {catalog?.tables.map((t) => (
              <button
                key={t.name}
                type="button"
                className={`sql-table-item ${selectedTable === t.name ? 'is-active' : ''}`}
                onClick={() => setSelectedTable(t.name)}
              >
                <span>{t.name}</span>
                <span className="col-count-pill">{t.columns.length} cols</span>
              </button>
            ))}
          </div>

          {activeTableMeta && (
            <div className="sql-schema-box">
              <div className="schema-box-head">
                <strong>{activeTableMeta.name}</strong>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() =>
                    setQuery(`SELECT *\nFROM ${activeTableMeta.name}\nLIMIT 25`)
                  }
                >
                  SELECT *
                </button>
              </div>
              <ul className="schema-col-list">
                {activeTableMeta.columns.map((c) => (
                  <li
                    key={c.name}
                    onClick={() => setQuery((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${c.name}`)}
                    title="Click to append column name to editor"
                  >
                    <span>{c.name}</span>
                    <code>{c.type}</code>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>

        {/* SQL Editor + Live Results */}
        <div className="sql-main-pane">
          <section className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <Terminal size={15} />
                <span>SQL Query Editor</span>
              </div>
              <div className="sql-editor-actions">
                <label className="limit-label">
                  Max Rows:
                  <select
                    value={limit}
                    onChange={(e) => setLimit(Number(e.target.value))}
                  >
                    <option value={50}>50</option>
                    <option value={200}>200</option>
                    <option value={500}>500</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => setQuery('')}
                >
                  <Trash2 size={13} /> Clear
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={running}
                  onClick={() => void runQuery(query, limit)}
                >
                  <Play size={14} />
                  <span>{running ? 'Running...' : 'Execute Spark SQL'}</span>
                </button>
              </div>
            </div>

            <textarea
              className="sql-textarea"
              rows={8}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void runQuery(query, limit);
                }
              }}
              placeholder="Write a SELECT or WITH CTE Spark SQL query... (Ctrl+Enter to execute)"
              spellCheck={false}
            />

            <div className="sql-telemetry-bar">
              {running ? (
                <span className="status-tag status-tag--running">Executing Spark DAG...</span>
              ) : execError ? (
                <span className="status-tag status-tag--error">
                  <AlertCircle size={13} /> Blocked / Query Error
                </span>
              ) : result ? (
                <>
                  <span className="status-tag status-tag--ok">
                    <CheckCircle2 size={13} /> SUCCESS
                  </span>
                  <span>Duration: <strong>{result.duration_ms} ms</strong></span>
                  <span>Rows Returned: <strong>{result.returned_rows}</strong>{result.truncated ? ' (limit reached)' : ''}</span>
                  <span>Partitions: <strong>{result.partitions}</strong></span>
                  <span>Engine: <strong>{result.engine}</strong></span>
                </>
              ) : (
                <span>Ready — press Ctrl+Enter or click Execute Spark SQL</span>
              )}
            </div>
          </section>

          {execError && (
            <div className="notice-banner notice-banner--error">
              <AlertCircle size={16} />
              <div>
                <strong>Spark SQL Execution Error:</strong> {execError}
              </div>
            </div>
          )}

          {result && (
            <section className="panel-card">
              <div className="panel-card-header">
                <div className="panel-card-title">
                  <span>Query Results ({result.returned_rows} rows)</span>
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={handleExportCsv}
                  disabled={result.rows.length === 0}
                >
                  <Download size={13} /> Export CSV
                </button>
              </div>

              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      {result.columns.map((col) => (
                        <th key={col}>{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.length === 0 ? (
                      <tr>
                        <td colSpan={Math.max(1, result.columns.length)} className="empty-table-cell">
                          Query completed cleanly with 0 matching rows.
                        </td>
                      </tr>
                    ) : (
                      result.rows.map((row, idx) => (
                        <tr key={idx}>
                          {result.columns.map((col) => {
                            const val = row[col];
                            return (
                              <td key={col} className={typeof val === 'number' ? 'mono-cell' : ''}>
                                {val === null || val === undefined ? 'null' : String(val)}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
