import { lazy, Suspense, useState, useEffect, useRef, useCallback } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  Trash2,
  Table,
  Box,
  Layers,
  Sliders,
  ChevronRight,
  Database,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Activity,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type {
  CustomDatasetMeta,
  DatasetProfile,
  QueryResult,
  VizType,
} from './types';
const BarMatrix3D = lazy(() => import('./visualizers/BarMatrix3D').then((module) => ({ default: module.BarMatrix3D })));
const ScatterPlot3D = lazy(() => import('./visualizers/ScatterPlot3D').then((module) => ({ default: module.ScatterPlot3D })));
const BubbleCluster3D = lazy(() => import('./visualizers/BubbleCluster3D').then((module) => ({ default: module.BubbleCluster3D })));
const SurfaceTerrain3D = lazy(() => import('./visualizers/SurfaceTerrain3D').then((module) => ({ default: module.SurfaceTerrain3D })));
const TimeProgression3D = lazy(() => import('./visualizers/TimeProgression3D').then((module) => ({ default: module.TimeProgression3D })));
const GeoPrism3D = lazy(() => import('./visualizers/GeoPrism3D').then((module) => ({ default: module.GeoPrism3D })));
import { DataPreviewTable } from './DataPreviewTable';
import { DatasetProfiler } from './DatasetProfiler';
import { API_BASE } from '../lib/api';
import { MotionSlider } from '../components/MotionControls';

const VIZ_TYPES: VizType[] = [
  'bar_matrix_3d',
  'scatter_3d',
  'bubble_3d',
  'surface_3d',
  'time_series_3d',
  'geo_map_3d',
];

interface DatasetStudioProps {
  dark?: boolean;
  onOpenFraudScan?: (datasetId: string) => void;
}

export function DatasetStudio({ dark = true, onOpenFraudScan }: DatasetStudioProps) {
  const chartSpecifiedInUrl = useRef(Boolean(new URLSearchParams(window.location.search).get('chart')));
  const [datasets, setDatasets] = useState<CustomDatasetMeta[]>([]);
  const [activeDatasetId, setActiveDatasetId] = useState<string | null>(null);
  const [loadingDatasets, setLoadingDatasets] = useState(false);
  const [datasetError, setDatasetError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'viz' | 'preview' | 'profile'>('viz');

  // Active dataset profile
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Visualization state
  const [vizType, setVizType] = useState<VizType>(() => {
    const requested = new URLSearchParams(window.location.search).get('chart');
    return VIZ_TYPES.find((type) => type === requested) ?? 'bar_matrix_3d';
  });
  const [xCol, setXCol] = useState<string>('');
  const [yCol, setYCol] = useState<string>('');
  const [zCol, setZCol] = useState<string>('');
  const [colorCol, setColorCol] = useState<string>('');
  const [sizeCol, setSizeCol] = useState<string>('');
  const [aggFunc, setAggFunc] = useState<string>('sum');
  const [heightScale, setHeightScale] = useState<number>(1.2);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (vizType === 'bar_matrix_3d') url.searchParams.delete('chart');
    else url.searchParams.set('chart', vizType);
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }, [vizType]);

  // Dynamic Query Result
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);

  // Upload state
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fullscreen container
  const [isFullscreen, setIsFullscreen] = useState(false);
  const studioContainerRef = useRef<HTMLDivElement>(null);

  const fetchDatasets = useCallback(() => {
    setLoadingDatasets(true);
    setDatasetError(null);
    fetch(`${API_BASE}/api/custom-datasets`)
      .then((res) => {
        if (!res.ok) throw new Error(`Dataset list request failed (HTTP ${res.status})`);
        return res.json();
      })
      .then((json) => {
        const list: CustomDatasetMeta[] = json.datasets || [];
        setDatasets(list);
        setLoadingDatasets(false);
        if (list.length > 0 && !activeDatasetId) {
          // Default to India State Cyber Infrastructure or first available
          const preferred =
            list.find((d) => d.id === 'india_state_cyber_infrastructure.csv') || list[0];
          setActiveDatasetId(preferred.id);
        }
      })
      .catch((error: unknown) => {
        setLoadingDatasets(false);
        setDatasetError(error instanceof Error ? error.message : String(error));
      });
  }, [activeDatasetId]);

  useEffect(() => {
    fetchDatasets();
  }, [fetchDatasets]);

  // Load Profile when activeDatasetId changes
  useEffect(() => {
    if (!activeDatasetId) return;
    setLoadingProfile(true);
    setProfileError(null);
    fetch(`${API_BASE}/api/custom-datasets/${activeDatasetId}/profile`)
      .then((res) => {
        if (!res.ok) throw new Error('Profile fetch failed');
        return res.json();
      })
      .then((data: DatasetProfile) => {
        setProfile(data);
        setLoadingProfile(false);

        // Deterministically map schema dimensions based on column types
        if (data.columns && data.columns.length > 0) {
          const numCols = data.columns.filter((c) => c.inferred_type === 'numeric');
          const catCols = data.columns.filter((c) => c.inferred_type === 'categorical');
          const geoCols = data.columns.filter((c) => c.semantic_type === 'india_state_ut');
          if (geoCols.length > 0 && numCols.length > 0) {
            if (!chartSpecifiedInUrl.current) setVizType('geo_map_3d');
            setXCol(geoCols[0].name);
            setYCol(numCols[0].name);
            setAggFunc('sum');
          } else {
            if (!chartSpecifiedInUrl.current) setVizType('bar_matrix_3d');
            setXCol(catCols[0]?.name || data.columns[0].name);
            setYCol(numCols[0]?.name || catCols[0]?.name || data.columns[0].name);
            setZCol(numCols[1]?.name || '');
            setAggFunc(numCols.length > 0 ? 'sum' : 'count');
          }
        }
      })
      .catch((error: unknown) => {
        setLoadingProfile(false);
        setProfileError(error instanceof Error ? error.message : String(error));
      });
  }, [activeDatasetId]);

  // Run dynamic analytical query whenever mappings change
  useEffect(() => {
    if (!activeDatasetId || !yCol) return;
    setQueryLoading(true);
    setQueryError(null);
    setQueryResult(null);

    fetch(`${API_BASE}/api/custom-datasets/${activeDatasetId}/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        x_col: xCol || undefined,
        y_col: yCol,
        z_col: zCol || undefined,
        color_col: colorCol || undefined,
        size_col: sizeCol || undefined,
        agg_func: aggFunc,
        limit: 300,
      }),
    })
      .then((res) => {
        if (!res.ok) throw new Error('Query failed');
        return res.json();
      })
      .then((data: QueryResult) => {
        setQueryResult(data);
        setQueryLoading(false);
      })
      .catch((error: unknown) => {
        setQueryLoading(false);
        setQueryError(
          error instanceof Error
            ? error.message
            : 'The selected dataset could not be queried. Check the backend connection and try again.',
        );
      });
  }, [activeDatasetId, xCol, yCol, zCol, colorCol, sizeCol, aggFunc]);

  // Handle File Upload
  const handleFileUpload = (file: File) => {
    setUploading(true);
    setUploadError(null);
    setUploadSuccess(null);

    const formData = new FormData();
    formData.append('file', file);

    fetch(`${API_BASE}/api/custom-datasets/upload`, {
      method: 'POST',
      body: formData,
    })
      .then((res) => {
        if (!res.ok) return res.json().then((err) => Promise.reject(err));
        return res.json();
      })
      .then((data) => {
        setUploading(false);
        setUploadSuccess(`Ingested "${file.name}" successfully (${data.row_count} rows).`);
        fetchDatasets();
        setActiveDatasetId(data.dataset_id);
      })
      .catch((err) => {
        setUploading(false);
        setUploadError(err.detail || 'File ingestion failed. Check CSV/JSON format.');
      });
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`Remove dataset "${id}" from workspace?`)) return;

    fetch(`${API_BASE}/api/custom-datasets/${id}`, {
      method: 'DELETE',
    })
      .then((res) => {
        if (!res.ok) throw new Error(`Dataset removal failed (HTTP ${res.status})`);
        return res.json();
      })
      .then(() => {
        setDatasetError(null);
        fetchDatasets();
        if (activeDatasetId === id) {
          setActiveDatasetId(null);
          setProfile(null);
          setQueryResult(null);
        }
      })
      .catch((error: unknown) => {
        setDatasetError(error instanceof Error ? error.message : String(error));
      });
  };

  const toggleFullscreen = () => {
    if (!studioContainerRef.current) return;
    if (!document.fullscreenElement) {
      studioContainerRef.current
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document
        .exitFullscreen()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  };

  const activeDataset = datasets.find((d) => d.id === activeDatasetId);
  const numericColumns = profile?.columns.filter((c) => c.inferred_type === 'numeric') || [];
  const allColumns = profile?.columns || [];

  return (
    <div
      ref={studioContainerRef}
      className={`dataset-studio-root ${isFullscreen ? 'studio-fullscreen' : ''}`}
    >
      {/* Studio Top Control Header */}
      <div className="studio-topbar">
        <div className="studio-identity">
          <div className="studio-icon-pill">
            <Database size={15} />
          </div>
          <div>
            <div className="studio-title-row">
              <h2 className="studio-title">Dataset Studio</h2>
              <span className="studio-version-tag">CSV DATA WORKSPACE</span>
            </div>
            <div className="studio-tagline">
              Apache Spark DataFrame profiler, missing/duplicate audit, schema compatibility check &amp; 3D exploration.
            </div>
          </div>
        </div>

        {/* View Mode Tabs */}
        <div className="studio-view-tabs">
          <button
            className={`studio-tab-btn ${activeTab === 'viz' ? 'active-tab' : ''}`}
            onClick={() => setActiveTab('viz')}
          >
            <Box size={13} />
            <span>3D Visualizer</span>
          </button>
          <button
            className={`studio-tab-btn ${activeTab === 'preview' ? 'active-tab' : ''}`}
            onClick={() => setActiveTab('preview')}
          >
            <Table size={13} />
            <span>Data Preview</span>
          </button>
          <button
            className={`studio-tab-btn ${activeTab === 'profile' ? 'active-tab' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
            <Activity size={13} />
            <span>Schema Profiler</span>
          </button>

          <button
            className="studio-fullscreen-btn"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
        </div>
      </div>

      {/* Main Studio Body: Left Sidebar + Center Workspace */}
      <div className="studio-body">
        {/* Left Pane: Dataset Library & Dropzone */}
        <div className="studio-sidebar">
          {/* Upload Dropzone */}
          <div
            className={`studio-dropzone ${uploading ? 'uploading' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                handleFileUpload(e.dataTransfer.files[0]);
              }
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.json,.jsonl"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handleFileUpload(e.target.files[0]);
                }
              }}
            />
            <UploadCloud size={20} className="dropzone-icon" />
            <div className="dropzone-text">
              <strong>Upload your own data</strong>
              <span>CSV, TSV, JSON, JSONL</span>
            </div>
            {uploading && <div className="dropzone-loader">Ingesting…</div>}
          </div>

          {uploadError && (
            <div className="studio-msg-badge error-msg">
              <AlertCircle size={12} />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadSuccess && (
            <div className="studio-msg-badge success-msg">
              <CheckCircle2 size={12} />
              <span>{uploadSuccess}</span>
            </div>
          )}
          {datasetError && (
            <div className="studio-msg-badge error-msg" role="alert">
              <AlertCircle size={12} />
              <span>{datasetError}</span>
            </div>
          )}

          {/* Dataset Library Header */}
          <div className="sidebar-section-header">
            <FileSpreadsheet size={13} />
            <span>Your datasets ({datasets.length})</span>
            <button className="icon-refresh-btn" onClick={fetchDatasets} title="Refresh dataset list">
              <RefreshCw size={11} className={loadingDatasets ? 'spin' : ''} />
            </button>
          </div>

          {/* Dataset List */}
          <div className="studio-dataset-list">
            {loadingDatasets && <div className="studio-list-state">Loading datasets…</div>}
            {profileError && (
              <div className="studio-msg-badge error-msg" role="alert">
                <AlertCircle size={12} />
                <span>{profileError}</span>
              </div>
            )}
            {datasets.map((d) => {
              const active = d.id === activeDatasetId;
              return (
                <div
                  key={d.id}
                  className={`dataset-list-item ${active ? 'active-item' : ''}`}
                  onClick={() => setActiveDatasetId(d.id)}
                >
                  <div className="dataset-item-info">
                    <strong className="dataset-name-label">{d.name}</strong>
                    <div className="dataset-meta-row">
                      <span>{d.row_count.toLocaleString()} rows</span>
                      <span>·</span>
                      <span>{d.column_count} cols</span>
                      <span>·</span>
                      <span>{d.size_formatted}</span>
                    </div>
                  </div>

                  <div className="dataset-item-badges">
                    {d.fraud_compatible && (
                      <span className="demo-badge" title="Schema compatible with Fraud Detection Engine">
                        FRAUD
                      </span>
                    )}
                    {d.is_demo ? (
                      <span className="demo-badge">REF</span>
                    ) : (
                      <button
                        className="delete-dataset-btn"
                        onClick={(e) => handleDelete(d.id, e)}
                        title="Delete custom dataset"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                    <ChevronRight size={13} className="item-arrow" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Center Workspace Area */}
        <div className="studio-workspace">
          {activeTab === 'viz' && (
            <div className="studio-viz-layout">
              {/* 3D Visualizer Canvas */}
              <div className="studio-canvas-container">
                {queryError && (
                  <div className="studio-viz-error" role="alert">
                    <AlertCircle size={16} />
                    <span>{queryError}</span>
                  </div>
                )}
                {queryLoading && (
                  <div className="studio-viz-overlay-loading">
                    <div className="map-loader-spinner" />
                    <span>Aggregating 3D coordinate matrices…</span>
                  </div>
                )}

                {queryResult && queryResult.points.length > 0 ? (
                  <Suspense fallback={<div className="studio-chart-error" role="status">Preparing chart…</div>}>
                    {vizType === 'bar_matrix_3d' && (
                      <BarMatrix3D data={queryResult} heightScale={heightScale} dark={dark} />
                    )}
                    {vizType === 'scatter_3d' && (
                      <ScatterPlot3D data={queryResult} dark={dark} />
                    )}
                    {vizType === 'bubble_3d' && (
                      <BubbleCluster3D data={queryResult} dark={dark} />
                    )}
                    {vizType === 'surface_3d' && (
                      <SurfaceTerrain3D data={queryResult} heightScale={heightScale} dark={dark} />
                    )}
                    {vizType === 'time_series_3d' && (
                      <TimeProgression3D data={queryResult} dark={dark} />
                    )}
                    {vizType === 'geo_map_3d' && (
                      <GeoPrism3D data={queryResult} dark={dark} />
                    )}
                  </Suspense>
                ) : (
                  <div className="studio-empty-viz">
                    <Activity size={32} />
                    <h4>
                      {activeDatasetId
                        ? 'No chart data is available for this dataset selection.'
                        : 'Select a dataset to render a 3D chart.'}
                    </h4>
                  </div>
                )}
              </div>

              {/* Right Variable Mapping Inspector */}
              <div className="studio-inspector">
                <div className="inspector-header">
                  <Sliders size={13} />
                  <span>Choose chart settings</span>
                </div>

                {/* 3D Visualization Type Selector */}
                <div className="inspector-group">
                  <label className="inspector-label">Chart type</label>
                  <div className="viz-type-grid">
                    {[
                      { id: 'bar_matrix_3d', label: 'Bar Matrix 3D' },
                      { id: 'scatter_3d', label: 'Scatter Cloud' },
                      { id: 'bubble_3d', label: 'Bubble 3D' },
                      { id: 'surface_3d', label: 'Surface 3D' },
                      { id: 'time_series_3d', label: '4D Temporal' },
                      { id: 'geo_map_3d', label: 'India Map 3D' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        className={`viz-type-btn ${vizType === m.id ? 'active' : ''}`}
                        onClick={() => setVizType(m.id as VizType)}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Coordinate Selectors */}
                <div className="inspector-group">
                  <label className="inspector-label">X-AXIS (CATEGORY / IDENTIFIER)</label>
                  <select
                    className="inspector-select"
                    value={xCol}
                    onChange={(e) => setXCol(e.target.value)}
                  >
                    <option value="">None / Serpentine Index</option>
                    {allColumns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.inferred_type})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="inspector-group">
                  <label className="inspector-label">Y-AXIS / HEIGHT ELEVATION (METRIC)</label>
                  <select
                    className="inspector-select"
                    value={yCol}
                    onChange={(e) => setYCol(e.target.value)}
                  >
                    {numericColumns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} (NUMERIC)
                      </option>
                    ))}
                  </select>
                </div>

                {(vizType === 'scatter_3d' || vizType === 'bubble_3d' || vizType === 'surface_3d') && (
                  <div className="inspector-group">
                    <label className="inspector-label">Z-AXIS / DEPTH (CONTINUOUS)</label>
                    <select
                      className="inspector-select"
                      value={zCol}
                      onChange={(e) => setZCol(e.target.value)}
                    >
                      <option value="">Auto Coordinate</option>
                      {numericColumns.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} (NUMERIC)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {vizType === 'bubble_3d' && (
                  <div className="inspector-group">
                    <label className="inspector-label">BUBBLE SIZE DIMENSION</label>
                    <select
                      className="inspector-select"
                      value={sizeCol}
                      onChange={(e) => setSizeCol(e.target.value)}
                    >
                      <option value="">Default Uniform Size</option>
                      {numericColumns.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} (NUMERIC)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="inspector-group">
                  <label className="inspector-label">AGGREGATION OPERATOR</label>
                  <div className="agg-btn-group">
                    {['sum', 'avg', 'count', 'max', 'min'].map((op) => (
                      <button
                        key={op}
                        className={`agg-btn ${aggFunc === op ? 'active' : ''}`}
                        onClick={() => setAggFunc(op)}
                      >
                        {op.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="inspector-group">
                  <MotionSlider
                    label="Chart height"
                    min={0.4}
                    max={3}
                    step={0.1}
                    value={heightScale}
                    onChange={setHeightScale}
                    formatValue={(value) => `${value.toFixed(1)}×`}
                    className="inspector-motion-slider"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'preview' && activeDatasetId && (
            <DataPreviewTable datasetId={activeDatasetId} />
          )}

          {activeTab === 'profile' && profile && (
            <DatasetProfiler
              profile={profile}
              onScanFraud={
                onOpenFraudScan && activeDatasetId
                  ? () => onOpenFraudScan(activeDatasetId)
                  : undefined
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}
