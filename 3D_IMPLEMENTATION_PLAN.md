# 3D Architecture & Implementation Plan (Phase 3–8)

**Selected Architecture:** Unified Single-WebGL Pipeline (`Three.js 0.170` + `React Three Fiber 8.18` + `Drei 9.122`) + `Recharts 2.15` for 2D comparisons, backed by existing FastAPI + Apache Spark SQL `4.0.1` APIs.

---

## Step 1 — Cartographic Optimization & Unit-Extruded 3D India Map (`src/lib/geo.ts`, `src/map/*`)
1. **Topology-Safe Douglas-Peucker Coordinate Simplification:**
   - Implement clean 2D planar Douglas-Peucker simplification inside `src/lib/geo.ts` (applied after `d3.geoConicConformal` projection, with adaptive safety keeping every closed ring at `>= 4` points and preserving all `36` jurisdictions, all MultiPolygon islands, and all `18` enclaves/holes).
   - Store original simplification metrics (`rawVertices` vs `simplifiedVertices`) so geographic fidelity can be audited and logged cleanly in `GEOGRAPHIC_DATA_VALIDATION.md`.
2. **Unit-Height Extrusion Geometry (`depth = 1.0`) Built Once Per Boundary Load:**
   - Refactor `buildStateGeometry(feature, frame, 1.0)` in `src/map/geometry.ts` + `useMapData.ts` so polygon triangulation runs **once** on GeoJSON load (`[raw]`).
   - Build separate clean **roof perimeter outline geometries (`LineSegments`)** directly from `outers` and `holes` instead of `EdgesGeometry(..., 28)` wall triangles.
   - Animate vertical elevation dynamically via `mesh.scale.y = currentDepth` and perimeter line `position.y = currentDepth + 0.002` inside `StateMesh.tsx` -> **0 ms triangulation cost** when switching years, modes, or dragging height!
3. **Calm Institutional Cartographic Materials & Controlled Lighting:**
   - Replace neon `#00FF41` emissives and colored directional floodlights with balanced neutral-warm key light + cool sky hemisphere fill + soft PCF shadows, refined matte-ceramic PBR `MeshStandardMaterial` (`roughness: 0.55, metalness: 0.08`), clean slate `#1E293B` -> `#0EA5E9` -> `#14B8A6` -> `#F59E0B` -> `#DC2626` sequential palette, plus a diverging palette for YoY Growth (`#38BDF8` contraction to `#F59E0B`/`#EF4444` surge).
   - Remove spinning `SelectionBeacon` and decorative `GroundRings`; replace with clean architectural selection outline & ground plinth shadow plane.
4. **5 Live Data-Driven India Map Modes (`MapSection` in `App.tsx` + `IndiaMap3D.tsx`):**
   - `cases`: Official Total Registered Cases (`2020–2024`, `/api/matrix`).
   - `yoy`: Year-over-Year Change % (`2021–2024`, `/api/matrix`, diverging scale).
   - `share`: National Share % (`2020–2024`, `/api/matrix`).
   - `caseload`: Law Enforcement Caseload / Priority Tier (`/api/intelligence/jurisdictions` `LEFT JOIN` `cases_per_station`, with explicit seeded-capacity disclaimer).
   - `suspicious`: Suspicious Transaction Anomalies (`/api/fraud/detect` city anomalies mapped honestly to Karnataka + explicit unavailability banner for the 35 states not covered by `transactions.csv`, never fabricating state data).
   - Preserve all 3D geometric display styles (`Prism`, `Column`, `Bubble`, `Bar Matrix`, `Flat`) + Camera Presets (`Default / Reset`, `3D Tilt`, `Top-Down`, `Fit Jurisdiction`) + rich interactive State Detail & Comparison Inspector Panel (Rank, Cases, YoY %, 5-yr Sparkline, National Share, Comparison Diff).

---

## Step 2 — Dedicated Interactive 3D Analytics Suite (`frontend/src/components/Analytics3D.tsx`, route `/app/analytics3d` or tab in `/app/analytics`)
Integrate a dedicated **3D Analytics** route (`/app/3d-analytics`, accessible from top nav & Overview) with ECharts GL-inspired `grid3D` WebGL scenes built in R3F + synced Recharts 2D panels, using **only real live API data**:
1. **A. 3D State-Wise Crime Analysis (`/api/matrix`):** Interactive 3D sorted bar landscape across all 36 jurisdictions with filter (`All 36`, `States Only`, `UTs Only`), metric selector (`Cases`, `5-Yr Total`, `National Share %`), click-to-select, hover tooltip, and camera reset.
2. **B. 3D Historical Crime Trends (`/api/matrix`):** True **Jurisdiction × Year (`2020–2024`) × Cases** 3D spatiotemporal matrix showing 5-year growth trajectories across top 15 states side-by-side in 3D space (with interactive state spotlight + synced 2D trend line).
3. **C. 3D Crime Category Analysis (`/api/analytics/crime-heads`):** True **Fraud Domain × Year × Cases** 3D grouped bar matrix from official Table 9A (`india_cyber_crimes.csv`), plus synced 2D Crime Head breakdown.
4. **D. 3D Jurisdiction Comparison (`/api/matrix`):** Multi-state selector (`2` to `5` states compared simultaneously across `2020–2024` in a 3D multi-lane bar cluster + delta table).
5. **E. 3D Fraud Detection Analytics (`/api/fraud/detect`):** Real **Amount × City/Account × Risk Score** 3D anomaly scatter + category severity summary, where clicking any 3D anomaly point inspects its transaction ID, Z-score, velocity burst, detection reason, and investigation status (`FALSE_POSITIVE` vs `OPEN`).

Also clean up `frontend/src/studio/visualizers/`:
- Remove synthetic sine waves in `SurfaceTerrain3D.tsx` and replace with genuine bilinear/bilinear-free stepped 3D bar/terrain grid anchored to exact point values + clean resource disposal.
- Add `Reset Camera` & clean visual encoding + disposal to `BarMatrix3D`, `ScatterPlot3D`, `BubbleCluster3D`, `TimeProgression3D`.

---

## Step 3 — Remove AI/SaaS Clutter & Refine Human-Designed UI (`HomeLanding.tsx`, `Overview.tsx`, `styles.css`)
- Replace `HomeLanding.tsx`'s toy handheld device frames (`hero-device`, `features-device`), fake scanning lasers, terminal `PID` fluff, oversized `FraudLens` watermark, and fallback synthetic bars with a **clean editorial intelligence overview** highlighting live reconciled KPIs, interactive quick-launch actions (3D India Map, 3D Analytics, Fraud Engine, Spark SQL Explorer), and system architecture facts.
- Upgrade `Overview.tsx` `pillars3d` option to real interactive R3F or remove fake CSS glow effects across cards; replace excessive `#00FF41` terminal flood in `styles.css` with a refined high-contrast **Slate / Ocean Cyan / Emerald / Amber** intelligence palette.
- Ensure zero false ML/AI terminology remains anywhere in copy or metadata.

---

## Step 4 — Validation & Final Deliverables
1. Run `npx tsc --noEmit`, `npm test`, `npx vite build`.
2. Verify all 36 jurisdictions, holes, simplified vertex counts, bounding boxes, and backend APIs against live FastAPI + Spark SQL `4.0.1` (`test_api_reconciliation.py` + `test_fraud_and_sql.py`).
3. Probe rendered preview routes (`/`, `/app`, `/app/map`, `/app/3d-analytics`, `/app/analytics`, `/app/fraud`, `/app/sql`, `/app/studio`, `/app/method`).
4. Complete all 6 Phase 10 reports (`3D_REFERENCE_RESEARCH.md`, `3D_IMPLEMENTATION_PLAN.md`, `3D_MAP_AND_ANALYTICS_AUDIT.md`, `GEOGRAPHIC_DATA_VALIDATION.md`, `3D_PERFORMANCE_REPORT.md`, `IMPLEMENTATION_REPORT.md`).
