// Public 3D Map Component: Hardware-checked WebGL scene, unit-extruded 36 jurisdictions,
// 5 visual geometry modes, data-driven sequential/diverging legends, camera framing presets,
// fit-to-selection, guided hotspot playback, and accessible keyboard list fallback.

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { VisibleCanvas } from '../VisibleCanvas';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Pause,
  Play,
  Square,
  Layers,
  List,
  Box,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type { ProjectedFeature } from '../lib/geo';
import { toScene, type Frame } from './geometry';
import { sceneUnionBounds, useMapData, type RenderMode3D } from './useMapData';
import { cameraStore, useCameraStore } from './cameraStore';
import { MapScene, type CityMarker } from './MapScene';
import { useMotionReduced } from '../motion-preferences';
import { MotionSlider, MotionTabs } from '../components/MotionControls';

export interface IndiaMap3DProps {
  cases: Map<string, number>;
  selected: string | null;
  compareTarget?: string | null;
  year: number;
  dark: boolean;
  onHover?: (name: string | null) => void;
  onSelect: (name: string) => void;
  compact?: boolean;
  metricName?: string;
  colorScale?: 'sequential' | 'diverging';
  valueFormatter?: (v: number) => string;
  cityMarkers?: CityMarker[];
  dataModeSlot?: ReactNode;
}

type TourStop =
  | { label: string; kind: 'india' }
  | { label: string; kind: 'state'; name: string };

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    if (!window.WebGLRenderingContext) return false;
    const context = c.getContext('webgl2') || c.getContext('webgl');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

function frameFeature(f: ProjectedFeature, frame: Frame) {
  const [x, z] = toScene(f.centroid[0], f.centroid[1], frame);
  const w = (f.bbox.maxX - f.bbox.minX) * frame.scale;
  const h = (f.bbox.maxY - f.bbox.minY) * frame.scale;
  const size = Math.max(w, h, 0.14);
  const dist = Math.max(size * 1.75, 1.45);
  return {
    position: [x + dist * 0.35, dist * 0.95, z + dist * 0.68] as [number, number, number],
    target: [x, 0, z] as [number, number, number],
  };
}

function frameIndia(frame: Frame, ordered: ProjectedFeature[]) {
  const b = sceneUnionBounds(ordered, frame);
  if (!b) {
    return {
      position: [0, 10.5, 8.2] as [number, number, number],
      target: [0, 0, 0] as [number, number, number],
    };
  }
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  return {
    position: [cx + span * 0.08, span * 1.02, cz + span * 0.78] as [number, number, number],
    target: [cx, 0.15, cz] as [number, number, number],
  };
}

function framePerspective(frame: Frame, ordered: ProjectedFeature[]) {
  const b = sceneUnionBounds(ordered, frame);
  if (!b) {
    return {
      position: [-4, 8, 11] as [number, number, number],
      target: [0, 0, 0] as [number, number, number],
    };
  }
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  return {
    position: [cx - span * 0.38, span * 0.78, cz + span * 1.02] as [number, number, number],
    target: [cx, 0, cz] as [number, number, number],
  };
}

function frameTopDown(frame: Frame, ordered: ProjectedFeature[]) {
  const b = sceneUnionBounds(ordered, frame);
  if (!b) {
    return {
      position: [0, 14, 0.5] as [number, number, number],
      target: [0, 0, 0] as [number, number, number],
    };
  }
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  return {
    position: [cx, span * 1.48, cz + 0.3] as [number, number, number],
    target: [cx, 0, cz] as [number, number, number],
  };
}

export function IndiaMap3D({
  cases,
  selected,
  compareTarget = null,
  year,
  dark,
  onHover,
  onSelect,
  compact = false,
  metricName = 'Registered cases',
  colorScale = 'sequential',
  valueFormatter,
  cityMarkers = [],
  dataModeSlot,
}: IndiaMap3DProps) {
  const [webgl] = useState(hasWebGL);
  const [webglLost, setWebglLost] = useState(false);
  const [viewMode, setViewMode] = useState<'3d' | 'list'>('3d');
  const [hovered, setHovered] = useState<string | null>(null);
  const [renderMode, setRenderMode] = useState<RenderMode3D>('prism');
  const [heightScale, setHeightScale] = useState<number>(1.2);
  const [showBorders, setShowBorders] = useState<boolean>(true);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const camera = useCameraStore();
  const tourTimer = useRef<number | null>(null);
  const reducedMotion = useMotionReduced();

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    return () => {
      if (tourTimer.current) window.clearInterval(tourTimer.current);
      cameraStore.setTour('idle');
      cameraStore.setTourIndex(0);
      cameraStore.clearGoal();
    };
  }, []);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const { intensity, signedIntensity, legendRange } = useMemo(() => {
    const out = new Map<string, number>();
    const signedOut = new Map<string, number>();
    const vals = [...cases.values()].filter((v) => Number.isFinite(v));
    let maxPos = 0;
    let maxAbs = 0;
    for (const v of vals) {
      maxPos = Math.max(maxPos, v);
      maxAbs = Math.max(maxAbs, Math.abs(v));
    }
    for (const [k, v] of cases) {
      out.set(k, maxPos > 0 ? Math.max(0, v) / maxPos : 0);
      signedOut.set(k, maxAbs > 0 ? v / maxAbs : 0);
    }
    const min = vals.length ? Math.min(...vals) : 0;
    const max = vals.length ? Math.max(...vals) : 0;
    return {
      intensity: out,
      signedIntensity: signedOut,
      legendRange: { min, max },
    };
  }, [cases]);

  const mapData = useMapData({ cases, year, heightScale, renderMode });

  const flyTo = useCallback(
    (position: [number, number, number], target: [number, number, number], duration: number) => {
      cameraStore.flyTo(position, target, reducedMotion ? 0 : duration);
    },
    [reducedMotion],
  );

  const tourStops = useMemo<TourStop[]>(() => {
    if (!mapData.ready) return [];
    const byVal = [...mapData.ordered]
      .filter((f) => cases.has(f.name))
      .sort((a, b) => Math.abs(cases.get(b.name) ?? 0) - Math.abs(cases.get(a.name) ?? 0));
    const top = byVal.slice(0, 8);
    return [
      { label: 'National Overview', kind: 'india' as const },
      ...top.map((f) => ({ label: f.name, kind: 'state' as const, name: f.name })),
    ];
  }, [mapData.ready, mapData.ordered, cases]);

  const flyToStop = useCallback(
    (index: number) => {
      const stop = tourStops[index];
      if (!stop || !mapData.ready) return;
      if (stop.kind === 'india') {
        const f = frameIndia(mapData.frame, mapData.ordered);
        flyTo(f.position, f.target, 1.0);
        setHovered(null);
      } else {
        const feat = mapData.features.get(stop.name);
        if (!feat) return;
        const f = frameFeature(feat, mapData.frame);
        flyTo(f.position, f.target, 1.0);
        setHovered(stop.name);
      }
    },
    [tourStops, mapData, flyTo],
  );

  useEffect(() => {
    if (reducedMotion || camera.tour !== 'playing' || tourStops.length === 0) {
      if (tourTimer.current) {
        window.clearInterval(tourTimer.current);
        tourTimer.current = null;
      }
      return;
    }
    const ms = Math.round(4200 / camera.tourSpeed);
    tourTimer.current = window.setInterval(() => {
      const next = (cameraStore.getSnapshot().tourIndex + 1) % tourStops.length;
      cameraStore.setTourIndex(next);
      flyToStop(next);
    }, ms);
    return () => {
      if (tourTimer.current) window.clearInterval(tourTimer.current);
    };
  }, [camera.tour, camera.tourSpeed, tourStops.length, flyToStop, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) cameraStore.setTour('idle');
  }, [reducedMotion]);

  const didInitialFly = useRef(false);
  useEffect(() => {
    if (!mapData.ready || didInitialFly.current) return;
    didInitialFly.current = true;
    const f = frameIndia(mapData.frame, mapData.ordered);
    flyTo(f.position, f.target, 0.8);
  }, [mapData.ready, mapData.frame, mapData.ordered, flyTo]);

  const lastSelected = useRef<string | null>(selected);
  useEffect(() => {
    if (!selected || !mapData.ready || selected === lastSelected.current) return;
    lastSelected.current = selected;
    const feat = mapData.features.get(selected);
    if (!feat) return;
    const f = frameFeature(feat, mapData.frame);
    flyTo(f.position, f.target, 0.85);
  }, [selected, mapData.ready, mapData.features, mapData.frame, flyTo]);

  const resetView = useCallback(() => {
    if (!mapData.ready) return;
    const f = frameIndia(mapData.frame, mapData.ordered);
    flyTo(f.position, f.target, 0.85);
  }, [mapData.ready, mapData.frame, mapData.ordered, flyTo]);

  const fitSelected = useCallback(() => {
    if (!mapData.ready || !selected) return;
    const feat = mapData.features.get(selected);
    if (!feat) return;
    const f = frameFeature(feat, mapData.frame);
    flyTo(f.position, f.target, 0.85);
  }, [mapData.ready, mapData.features, mapData.frame, selected, flyTo]);

  const setPerspectiveView = useCallback(() => {
    if (!mapData.ready) return;
    const f = framePerspective(mapData.frame, mapData.ordered);
    flyTo(f.position, f.target, 0.85);
  }, [mapData.ready, mapData.frame, mapData.ordered, flyTo]);

  const setTopDownView = useCallback(() => {
    if (!mapData.ready) return;
    const f = frameTopDown(mapData.frame, mapData.ordered);
    flyTo(f.position, f.target, 0.85);
  }, [mapData.ready, mapData.frame, mapData.ordered, flyTo]);

  const jumpToJurisdiction = useCallback(
    (name: string) => {
      if (mapData.ready) {
        const feat = mapData.features.get(name);
        if (feat) {
          const f = frameFeature(feat, mapData.frame);
          flyTo(f.position, f.target, 0.85);
        }
      }
      lastSelected.current = name;
      onSelect(name);
    },
    [mapData.ready, mapData.features, mapData.frame, onSelect, flyTo],
  );

  const sortedList = useMemo(() => {
    return [...mapData.ordered].sort(
      (a, b) => (cases.get(b.name) ?? -Infinity) - (cases.get(a.name) ?? -Infinity),
    );
  }, [mapData.ordered, cases]);

  const fmtVal = (v: number) => (valueFormatter ? valueFormatter(v) : v.toLocaleString('en-IN'));

  if (!webgl || webglLost || viewMode === 'list') {
    return (
      <div className="flat-map-fallback" aria-label="State and union territory case list">
        <div className="flat-fallback-header">
          <div>
            <strong>
              {!webgl || webglLost
                ? '3D WebGL view unavailable — showing accessible jurisdiction grid'
                : `All ${mapData.ordered.length || 36} Jurisdictions · ${metricName} (${year})`}
            </strong>
            <p>Select any state or union territory to inspect its dossier.</p>
          </div>
          {webgl && !webglLost && (
            <button
              type="button"
              className="map-toggle-btn active"
              onClick={() => setViewMode('3d')}
            >
              <Box size={13} />
              <span>Return to 3D Map</span>
            </button>
          )}
        </div>
        <ul>
          {sortedList.map(({ name, category }) => {
            const val = cases.get(name);
            const isSel = selected === name;
            return (
              <li key={name}>
                <button
                  type="button"
                  className={isSel ? 'active-fallback-row' : ''}
                  aria-label={`${name}, ${val != null ? fmtVal(val) : 'no telemetry'}`}
                  onClick={() => onSelect(name)}
                >
                  <span>
                    {name}
                    {category === 'Union Territory' ? ' (UT)' : ''}
                  </span>
                  <strong className="tabular-num">{val != null ? fmtVal(val) : '—'}</strong>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  if (mapData.error) {
    return (
      <div className="map-fallback">
        <AlertTriangle size={18} />
        <div>
          <strong>Boundary Dataset Error</strong>
          <p>{mapData.error}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`map3d-wrapper ${compact ? 'compact-wrapper' : ''} ${isFullscreen ? 'fullscreen-map' : ''}`}
    >
      <VisibleCanvas
        shadows
        camera={{ position: [0, 12, 9], fov: 40, near: 0.1, far: 200 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onPointerMissed={() => {
          setHovered(null);
          onHover?.(null);
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (ev) => {
            ev.preventDefault();
            setWebglLost(true);
          });
        }}
      >
        <Suspense fallback={null}>
          {mapData.ready && (
            <MapScene
              ordered={mapData.ordered}
              frame={mapData.frame}
              geometries={mapData.geometries}
              perimeters={mapData.perimeters}
              depths={mapData.depths}
              metricHeights={mapData.metricHeights}
              intensity={intensity}
              signedIntensity={signedIntensity}
              colorScale={colorScale}
              cases={cases}
              selected={selected}
              compareTarget={compareTarget}
              hovered={hovered}
              year={year}
              compact={compact}
              showBorders={showBorders}
              showLabels={showLabels}
              renderMode={renderMode}
              metricName={metricName}
              valueFormatter={valueFormatter}
              cityMarkers={cityMarkers}
              onHover={(n) => {
                setHovered(n);
                onHover?.(n);
              }}
              onSelect={(n) => {
                lastSelected.current = n;
                onSelect(n);
              }}
              dark={dark}
              motionReduced={reducedMotion}
            />
          )}
        </Suspense>
      </VisibleCanvas>

      {!mapData.ready && (
        <div className="map3d-loading">
          <div className="map-loader-spinner" />
          <span>Projecting 36 administrative boundaries…</span>
        </div>
      )}

      {/* Legend */}
      <div className="map-case-legend" aria-label="Map metric legend">
        <strong>
          {metricName} ({year})
        </strong>
        <div className="map-legend-scale">
          <span className="tabular-num">{fmtVal(legendRange.min)}</span>
          <span
            className={`map-legend-gradient ${colorScale === 'diverging' ? 'diverging' : ''}`}
            aria-hidden="true"
          />
          <span className="tabular-num">{fmtVal(legendRange.max)}</span>
        </div>
        <div className="map-legend-zero">
          <span className="map-legend-zero-swatch" aria-hidden="true" />
          <span>Zero or unavailable</span>
        </div>
        {mapData.ready && !compact && (
          <div className="map-legend-geo-meta">
            {mapData.geometryStats.jurisdictionCount} regions ·{' '}
            {mapData.geometryStats.simplifiedVertices.toLocaleString()} simplified vertices
          </div>
        )}
      </div>

      {/* Full-Cockpit Floating Controls */}
      {!compact && (
        <div className="map-controls-overlay">
          <div className="map-hud-top-left">
            {dataModeSlot && <div className="map-data-mode-slot">{dataModeSlot}</div>}

            <div className="camera-presets-bar">
              <button type="button" className="preset-btn" onClick={resetView} title="Default India overview">
                Reset
              </button>
              <button type="button" className="preset-btn" onClick={setPerspectiveView} title="Oblique 3D perspective">
                3D Tilt
              </button>
              <button type="button" className="preset-btn" onClick={setTopDownView} title="Top-down orthographic angle">
                Top-Down
              </button>
              {selected && (
                <button
                  type="button"
                  className="preset-btn"
                  onClick={fitSelected}
                  title={`Center camera on ${selected}`}
                >
                  <Crosshair size={11} /> Fit
                </button>
              )}
              <button
                type="button"
                className="preset-btn"
                onClick={() => setViewMode('list')}
                title="Switch to accessible keyboard list"
              >
                <List size={12} />
                <span>List</span>
              </button>
            </div>

            <div className="map-render-controls">
              <MotionTabs
                value={renderMode}
                options={[
                  { value: 'prism', label: 'Prism' },
                  { value: 'column', label: 'Column' },
                  { value: 'bubble', label: 'Bubble' },
                  { value: 'bar_matrix', label: 'Bars' },
                  { value: 'choropleth', label: 'Flat' },
                ]}
                onChange={setRenderMode}
                label="Map style"
                className="map-render-mode-group"
                tabClassName="map-render-mode-btn"
              />

              {renderMode !== 'choropleth' && (
                <MotionSlider
                  label="Height"
                  min={0.4}
                  max={2.4}
                  step={0.1}
                  value={heightScale}
                  onChange={setHeightScale}
                  formatValue={(value) => `${value.toFixed(1)}×`}
                  className="map-motion-slider"
                />
              )}

              <div className="map-display-toggles">
                <button
                  type="button"
                  className={`map-toggle-btn ${showBorders ? 'active' : ''}`}
                  onClick={() => setShowBorders((prev) => !prev)}
                  title="Toggle State Boundary Lines"
                >
                  <Layers size={12} />
                  <span>Borders</span>
                </button>

                <button
                  type="button"
                  className={`map-toggle-btn ${showLabels ? 'active' : ''}`}
                  onClick={() => setShowLabels((prev) => !prev)}
                  title="Toggle State Labels"
                >
                  <span>Labels</span>
                </button>

                <button
                  type="button"
                  className="map-toggle-btn"
                  onClick={toggleFullscreen}
                  title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                  aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                >
                  {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                </button>
              </div>
            </div>
          </div>

          <div className="quick-jump-bar">
            <label htmlFor="map-region-select">Jump to</label>
            <select
              id="map-region-select"
              aria-label="Jump to a state or union territory on the map"
              value={selected ?? ''}
              onChange={(event) => jumpToJurisdiction(event.target.value)}
            >
              <option value="" disabled>
                Select jurisdiction…
              </option>
              {mapData.ordered.map(({ name }) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="tour-control-deck">
            <div className="tour-action-row">
              <button
                type="button"
                className="tour-btn primary-tour-btn"
                title={camera.tour === 'playing' ? 'Pause tour' : 'Start guided hotspot tour'}
                onClick={() => {
                  if (camera.tour === 'playing') {
                    cameraStore.setTour('paused');
                  } else {
                    cameraStore.setTour('playing');
                    flyToStop(camera.tourIndex);
                  }
                }}
                disabled={tourStops.length === 0 || reducedMotion}
              >
                {camera.tour === 'playing' ? <Pause size={13} /> : <Play size={13} />}
                <span>
                  {camera.tour === 'playing'
                    ? 'Pause'
                    : camera.tour === 'paused'
                      ? 'Resume'
                      : 'Hotspot Tour'}
                </span>
              </button>

              <button
                type="button"
                className="tour-btn ghost-tour-btn"
                title="Previous stop"
                aria-label="Previous stop"
                onClick={() => {
                  const i = (camera.tourIndex - 1 + tourStops.length) % Math.max(1, tourStops.length);
                  cameraStore.setTourIndex(i);
                  flyToStop(i);
                }}
                disabled={tourStops.length === 0 || reducedMotion}
              >
                <ChevronLeft size={14} />
              </button>

              <button
                type="button"
                className="tour-btn ghost-tour-btn"
                title="Next stop"
                aria-label="Next stop"
                onClick={() => {
                  const i = (camera.tourIndex + 1) % Math.max(1, tourStops.length);
                  cameraStore.setTourIndex(i);
                  flyToStop(i);
                }}
                disabled={tourStops.length === 0 || reducedMotion}
              >
                <ChevronRight size={14} />
              </button>

              <button
                type="button"
                className="tour-btn ghost-tour-btn"
                title="Stop tour"
                aria-label="Stop tour"
                onClick={() => {
                  cameraStore.setTour('idle');
                  cameraStore.setTourIndex(0);
                  setHovered(null);
                  resetView();
                }}
                disabled={camera.tour === 'idle'}
              >
                <Square size={12} />
              </button>

              <div className="tour-speed-select" title="Camera Fly-to Speed">
                <Compass size={12} />
                <select
                  aria-label="Tour speed"
                  value={camera.tourSpeed}
                  onChange={(e) => cameraStore.setTourSpeed(Number(e.target.value))}
                >
                  <option value={0.5}>0.5×</option>
                  <option value={1}>1.0×</option>
                  <option value={1.5}>1.5×</option>
                  <option value={2}>2.0×</option>
                </select>
              </div>
            </div>

            {tourStops.length > 0 && (
              <div className="tour-progress-status">
                <span className="status-indicator-dot" />
                <span>
                  {camera.tour === 'idle'
                    ? `Tour Ready · ${tourStops.length - 1} hotspots`
                    : `Stop ${camera.tourIndex + 1}/${tourStops.length} · ${tourStops[camera.tourIndex]?.label ?? ''}`}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
