// Loads and prepares simplified boundary features, unit-extruded geometries
// (computed once per load so year/height/mode transitions run in O(1) without CPU rebuilds),
// clean perimeter outlines, and mode-specific elevation metrics.

import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { loadIndiaGeoJSON, projectAll, unionBBox, type ProjectedFeature } from '../lib/geo';
import {
  buildStateGeometry,
  buildStatePerimeterGeometry,
  computeFrame,
  toScene,
  type Frame,
} from './geometry';

export type RenderMode3D = 'prism' | 'column' | 'bubble' | 'bar_matrix' | 'relief' | 'choropleth';

export interface MapData {
  features: Map<string, ProjectedFeature>;
  ordered: ProjectedFeature[];
  frame: Frame;
  /** Memoized unit-height (depth = 1.0) geometries — scaled on GPU via mesh.scale.y */
  geometries: Map<string, THREE.ExtrudeGeometry>;
  /** Crisp perimeter roof outlines at Y = 0 — elevated cleanly with state cap height */
  perimeters: Map<string, THREE.BufferGeometry>;
  /** Polygon extrusion height in scene units */
  depths: Map<string, number>;
  /** Data-driven vertical height used by columns, bars, pins, tooltips */
  metricHeights: Map<string, number>;
  geometryStats: { rawVertices: number; simplifiedVertices: number; jurisdictionCount: number };
  ready: boolean;
  error: string | null;
}

export interface MapDataOptions {
  cases: Map<string, number>;
  year?: number;
  heightScale?: number;
  renderMode?: RenderMode3D;
}

export const BASEPLATE_DEPTH = 0.06;

/** Data-driven elevation scale with clear architectural relief and sqrt compression. */
export function depthFor(
  val: number,
  maxAbs: number,
  renderMode: RenderMode3D = 'prism',
  heightScale = 1.0,
): number {
  if (renderMode === 'choropleth') return BASEPLATE_DEPTH;
  if (maxAbs <= 0) return BASEPLATE_DEPTH * heightScale;
  const ratio = Math.max(0, Math.abs(val)) / maxAbs;
  const t = Math.sqrt(ratio);
  if (renderMode === 'relief') {
    return (0.06 + 0.58 * t) * heightScale;
  }
  return (0.08 + 1.32 * t) * heightScale;
}

export function useMapData(options: MapDataOptions): MapData {
  const [raw, setRaw] = useState<{
    features: Map<string, ProjectedFeature>;
    ordered: ProjectedFeature[];
    frame: Frame;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { cases, heightScale = 1.0, renderMode = 'prism' } = options;

  useEffect(() => {
    let cancelled = false;
    loadIndiaGeoJSON()
      .then((collection) => {
        if (cancelled) return;
        const features = projectAll(collection);
        if (features.size === 0) throw new Error('Boundary file contained no usable features');
        const ordered = [...features.values()].sort((a, b) => a.name.localeCompare(b.name));
        const frame = computeFrame(ordered.map((f) => f.bbox));
        setRaw({ features, ordered, frame });
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Build unit-height ExtrudeGeometries and perimeter line buffers ONCE when GeoJSON loads
  const { geometries, perimeters, geometryStats } = useMemo(() => {
    const geomMap = new Map<string, THREE.ExtrudeGeometry>();
    const perimMap = new Map<string, THREE.BufferGeometry>();
    let rawVertices = 0;
    let simplifiedVertices = 0;

    if (!raw) {
      return {
        geometries: geomMap,
        perimeters: perimMap,
        geometryStats: { rawVertices: 0, simplifiedVertices: 0, jurisdictionCount: 0 },
      };
    }

    for (const f of raw.ordered) {
      rawVertices += f.rawVertexCount;
      simplifiedVertices += f.simplifiedVertexCount;
      geomMap.set(f.name, buildStateGeometry(f, raw.frame, 1.0));
      perimMap.set(f.name, buildStatePerimeterGeometry(f, raw.frame));
    }

    return {
      geometries: geomMap,
      perimeters: perimMap,
      geometryStats: {
        rawVertices,
        simplifiedVertices,
        jurisdictionCount: raw.ordered.length,
      },
    };
  }, [raw]);

  // Dispose geometries & line buffers cleanly on unmount / GeoJSON swap
  useEffect(() => {
    return () => {
      for (const g of geometries.values()) g.dispose();
      for (const p of perimeters.values()) p.dispose();
    };
  }, [geometries, perimeters]);

  const useFlatBaseplate =
    renderMode === 'choropleth' ||
    renderMode === 'column' ||
    renderMode === 'bubble' ||
    renderMode === 'bar_matrix';

  const { depths, metricHeights } = useMemo(() => {
    const depthMap = new Map<string, number>();
    const metricMap = new Map<string, number>();
    if (!raw) return { depths: depthMap, metricHeights: metricMap };

    let maxAbs = 0;
    for (const f of raw.ordered) {
      const v = cases.get(f.name);
      if (v !== undefined && Number.isFinite(v)) {
        maxAbs = Math.max(maxAbs, Math.abs(v));
      }
    }

    for (const f of raw.ordered) {
      const v = cases.get(f.name) ?? 0;
      const metricDepth = depthFor(
        v,
        maxAbs,
        renderMode === 'choropleth' ? 'prism' : renderMode,
        heightScale,
      );
      const polyDepth = useFlatBaseplate ? BASEPLATE_DEPTH : metricDepth;
      depthMap.set(f.name, polyDepth);
      metricMap.set(f.name, metricDepth);
    }

    return { depths: depthMap, metricHeights: metricMap };
  }, [raw, cases, heightScale, renderMode, useFlatBaseplate]);

  return {
    features: raw?.features ?? new Map(),
    ordered: raw?.ordered ?? [],
    frame: raw?.frame ?? computeFrame([]),
    geometries,
    perimeters,
    depths,
    metricHeights,
    geometryStats,
    ready: raw !== null,
    error,
  };
}

export function sceneUnionBounds(
  ordered: ProjectedFeature[],
  frame: Frame,
): { minX: number; minZ: number; maxX: number; maxZ: number } | null {
  if (!ordered.length) return null;
  const bb = unionBBox(ordered);
  const [x0, z0] = toScene(bb.minX, bb.minY, frame);
  const [x1, z1] = toScene(bb.maxX, bb.maxY, frame);
  return {
    minX: Math.min(x0, x1),
    minZ: Math.min(z0, z1),
    maxX: Math.max(x0, x1),
    maxZ: Math.max(z0, z1),
  };
}
