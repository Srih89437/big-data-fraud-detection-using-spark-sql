import { describe, expect, it } from 'vitest';
import rawGeoText from '../../public/geo/india-states.geojson?raw';
import {
  DATASET_JURISDICTIONS,
  projectAll,
  type GeoJsonFeatureCollection,
} from './geo';
import {
  buildStateGeometry,
  buildStatePerimeterGeometry,
  computeFrame,
} from '../map/geometry';

describe('India 36-jurisdiction GeoJSON validation & geometry pipeline', () => {
  const rawJson = JSON.parse(rawGeoText) as GeoJsonFeatureCollection;

  it('matches all 28 States and 8 Union Territories with zero missing or duplicate entries', () => {
    expect(rawJson.features).toHaveLength(36);

    const projected = projectAll(rawJson);
    expect(projected.size).toBe(36);

    const states = [...projected.values()].filter((f) => f.category === 'State');
    const uts = [...projected.values()].filter((f) => f.category === 'Union Territory');
    expect(states).toHaveLength(28);
    expect(uts).toHaveLength(8);

    for (const canonical of DATASET_JURISDICTIONS) {
      expect(projected.has(canonical)).toBe(true);
    }
  });

  it('preserves islands, holes, valid polylabel centroids, and reduces vertex overhead via simplification', () => {
    const projected = projectAll(rawJson);
    const ordered = [...projected.values()];
    const frame = computeFrame(ordered.map((f) => f.bbox));

    let totalRaw = 0;
    let totalSimplified = 0;
    let totalHoles = 0;

    for (const f of ordered) {
      totalRaw += f.rawVertexCount;
      totalSimplified += f.simplifiedVertexCount;
      totalHoles += f.holes.reduce((acc, h) => acc + h.length, 0);

      expect(f.outers.length).toBeGreaterThanOrEqual(1);
      expect(Number.isFinite(f.centroid[0])).toBe(true);
      expect(Number.isFinite(f.centroid[1])).toBe(true);

      const geom = buildStateGeometry(f, frame, 1.0);
      const perim = buildStatePerimeterGeometry(f, frame);
      expect(geom.attributes.position.count).toBeGreaterThan(0);
      expect(perim.attributes.position.count).toBeGreaterThan(0);
      geom.dispose();
      perim.dispose();
    }

    expect(totalHoles).toBe(18);
    expect(totalRaw).toBe(116391);
    expect(totalSimplified).toBeLessThan(totalRaw * 0.5);
    console.info(`GEO_SIMPLIFICATION: raw=${totalRaw}, simplified=${totalSimplified}, holes=${totalHoles}`);
  });
});
