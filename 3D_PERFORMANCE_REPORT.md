# 3D Performance & WebGL Optimization Report

**Engine:** Single-Context `Three.js 0.170.0` + `React Three Fiber 8.18.0` + `Drei 9.122.0` (`2D` paired with `Recharts 2.15.4`)  

---

## 1. Key Bottlenecks Resolved

| Area | Before Refactor | After Refactor |
|---|---|---|
| **Vertex Load (`india-states.geojson`)** | `116,391` vertices triangulated directly on CPU | Iterative Douglas-Peucker simplification (`simplifyClosedRing`, tolerance `0.35`) drops count to **`11,492` vertices** (**90.1% reduction**) while keeping all `36` features and `18` holes. |
| **Year / Slider / Mode Switching** | `useMapData` rebuilt all `36` `ExtrudeGeometry` objects on every `cases`, `year`, `heightScale`, or `renderMode` change | **`useMemo(..., [raw])` builds unit-height (`depth = 1.0`) `ExtrudeGeometry` once on load**; height transitions animate in `O(1)` via `mesh.scale.y` and roof `LineSegments` `position.y` inside `useFrame`. |
| **Boundary Edge Rendering** | `new THREE.EdgesGeometry(geometry, 28)` generated extra wall triangle crease lines | Clean **2D perimeter `BufferGeometry` (`buildStatePerimeterGeometry`)** rendered solely on the cap roof edge (`y = depth + 0.004`). |
| **Surface Terrain Visualizer** | Un-disposed `PlaneGeometry` with synthetic `Math.sin * Math.cos` distortion | Strict record-mapped elevation grid (`SurfaceTerrain3D.tsx`) with explicit `geometry.dispose()` cleanup. |
| **WebGL Context Budget** | Avoided adding `deck.gl` or `echarts-gl` alongside R3F | Single WebGL context per active canvas (`VisibleCanvas` pauses `frameloop` to `'never'` when scrolled offscreen and clamps `dpr={[1, 1.5]}`). |

---

## 2. Code-Splitting & Bundle Telemetry (Vite Production Build)

Measured from `npx vite build` (`1.68s`):
- `dist/assets/IndiaMap3D-BO0_agZc.js` (`30.99 kB` / `10.12 kB` gzip) — Lazy-loaded chunk for 3D India Map
- `dist/assets/Analytics3D-CTExP83L.js` (`24.24 kB` / `6.92 kB` gzip) — Lazy-loaded chunk for 3D Analytics Workbench
- `dist/assets/DatasetStudio-DfbWUglQ.js` (`23.47 kB` / `6.82 kB` gzip) — Lazy-loaded chunk for Studio + 3D visualizers (`ScatterPlot3D`: `3.62 kB`, `BarMatrix3D`: `2.92 kB`, `BubbleCluster3D`: `3.59 kB`, `SurfaceTerrain3D`: `2.00 kB`, `TimeProgression3D`: `4.76 kB`, `GeoPrism3D`: `1.21 kB`)

---

## 3. Memory Safety & GPU Lifecycle Controls
- `useMapData.ts` disposes every `THREE.ExtrudeGeometry` and perimeter `THREE.BufferGeometry` in `useEffect` cleanup.
- `StateMesh.tsx` disposes both cap and wall `MeshStandardMaterial` instances cleanly and resets `document.body.style.cursor` on unmount.
- `IndiaMap3D.tsx` listens for `webglcontextlost` with `preventDefault()` and drops gracefully to the keyboard-accessible 36-jurisdiction list view if WebGL hardware fails.
