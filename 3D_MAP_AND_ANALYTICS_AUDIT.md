# 3D Map & Analytics Technical Audit (Phase 2)

**Audit Scope:** `frontend/src/map/*`, `frontend/src/lib/geo.ts`, `frontend/public/geo/india-states.geojson`, `frontend/src/studio/visualizers/*`, `frontend/src/components/*`, `backend/main.py`  
**Audit Date:** 29 November 2026  

---

## 1. Existing 3D India Map Audit

### 1.1 What Already Works
- **36-Jurisdiction Boundary Alignment:** Python verification of `frontend/public/geo/india-states.geojson` confirmed all `36` features (`28` States + `8` UTs) normalize 1:1 to `data/statewise_cyber_crimes_2020_2024.csv` (`0` unmatched regions) and include `18` interior polygon holes + MultiPolygon island geometries.
- **Projection & Anchoring (`src/lib/geo.ts`):** Uses Survey of India-standard Lambert Conic Conformal projection (`parallels([12.5, 32.0])`) and `polylabel` interior centroids (so labels/markers land inside crescent states like Goa/Sikkim/Andaman).
- **Drag-Safe Picking (`StateMesh.tsx`):** `onClick` checks `e.delta > 5` so camera dragging does not accidentally select states.
- **WebGL Context-Loss & List Fallback (`IndiaMap3D.tsx`):** Falls back cleanly to a sorted accessible button list when WebGL is disabled or lost.

### 1.2 Critical Problems Found in Existing 3D Map
1. **Severe CPU Geometry Re-Triangulation Bottleneck (`useMapData.ts`):**
   - `india-states.geojson` contains **`116,391` raw polygon vertices (`4,984.2 KB`)** across all 36 features (e.g., Andaman & Nicobar = `9,252`, West Bengal = `9,193`, Madhya Pradesh = `8,944`).
   - `useMapData.ts` includes `[raw, cases, year, heightScale, renderMode]` in the `useMemo` dependency array calling `buildStateGeometry(f, raw.frame, polyDepth)`. Consequently, **every year switch, time-lapse tick, render-mode toggle, or height-slider drag tears down and re-extrudes 116,391 vertices on the main thread**, causing noticeable frame hitches and memory churn.
2. **Faceted Wall Artifacts from `EdgesGeometry(geometry, 28)` (`StateMesh.tsx`):**
   - Calling `THREE.EdgesGeometry` on multi-thousand-vertex curved extruded coastal polygons creates distracting vertical crease lines down the side walls while cluttering fine coastlines. Rendering clean **2D cap perimeter outlines** positioned at `y = currentHeight` gives crisp cartographic separation like deck.gl `GeoJsonLayer`.
3. **Excessive Neon / Sci-Fi Radar Aesthetic (`MapScene.tsx`, `StateMesh.tsx`, `IndiaMap3D.tsx`):**
   - Bright `#00FF41` emissive floods (`0.35–0.65`), spinning pulsing beacon rings (`SelectionBeacon`), concentric radar `GroundRings`, and colored directional floodlights (`#00E5FF` / `#00FF41`) detract from executive cartographic readability and violate calm human-designed data-intelligence aesthetics.
4. **Incomplete Data-Driven Map Encodings (`IndiaMap3D.tsx` / `MapScene.tsx`):**
   - Only accepts a single flat `cases: Map<string, number>`. Users cannot switch map encodings between **Total Reported Cases**, **Year-over-Year Velocity (%)**, **National Share (%)**, **Law Enforcement Caseload (Cases/Station)**, or **Transaction Anomaly Hubs**, nor view historical sparklines/yoy/comparison stats directly when selecting a jurisdiction in the map panel.
5. **Mode Visuals Need Refinement:**
   - `column`, `bubble`, and `bar_matrix` on `MapScene.tsx` sit on a `0.05` flat baseplate with basic monochrome `#10B981` primitives, no height pedestal rings, no subtle data-value color gradient across columns/bars, and lack clear legend unit switching when comparing metrics.

---

## 2. Existing 3D Analytics & Studio Visualizers Audit

| Component | Current Behavior | Audit Finding / Defect |
|---|---|---|
| **Dedicated 3D Analytics View** | *Does not exist* (only Overview `3D Pillars` CSS divs & Studio generic CSV charts) | **Missing.** No dedicated interactive 3D analytics workspace covering State-wise Crime, Historical 36×5 Trends, Table 9A Crime Domains, Jurisdiction Comparison, and Fraud Detection Analytics. |
| `Overview.tsx` (`pillars3d`) | CSS `perspective` divs styled with neon green glow | **Look & feel flaw.** Decorative CSS pseudo-3D div bars rather than true interactive WebGL charts with tooltips/camera/filters. |
| `SurfaceTerrain3D.tsx` | Adds synthetic sine waves (`Math.sin(x * 0.8) * Math.cos(z * 0.8) * 0.4`) onto `PlaneGeometry` and wraps records via `i % count`, never disposes geometry | **Misleading data encoding + VRAM leak.** Fabricates wavy terrain unrelated to actual discrete records. |
| `BarMatrix3D.tsx`, `BubbleCluster3D.tsx`, `ScatterPlot3D.tsx`, `TimeProgression3D.tsx` | Render R3F canvases with inline materials | Lack **Reset Camera** controls, lack proper axis tick/scale labels, emit bright `#00FF41` emissive tints, and allocate raw `THREE.Color`/geometries in render loops or without clean disposal helpers. |

---

## 3. UI/UX & Unnecessary AI/SaaS Gimmick Audit

Searched `frontend/src/` via `Select-String` (`chatbot|copilot|\bAI\b|machine learning|neural|predictive|llm|openai|gemini|assistant`):
- Good news: **0** fake chatbot/LLM/ML-claim widgets were left in code!
- However, **`HomeLanding.tsx` and global styling (`styles.css`)** retain flashy **retro-terminal / gadget-SaaS UI tropes**:
  - `HomeLanding.tsx` lines `208–240` & `400–482`: renders fake toy hardware bezels (`hero-device`, `features-device`) with fake animated scan lines (`device-scan-line`), fake green reset buttons (`↺`), decorative `chartBars` synthetic arrays (`[65, 82, 48, 92...]` when backend is warming), and simulated terminal lines (`PID spark_driver ... COMPLETE`) mimicking generic hacker templates rather than a senior data-intelligence product.
  - Global accent tokens rely heavily on `#00FF41` terminal matrix green across shadows, borders, cards, and gradients, overpowering readable typography and cartographic contrast.
