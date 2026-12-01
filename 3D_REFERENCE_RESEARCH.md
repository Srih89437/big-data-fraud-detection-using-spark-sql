# 3D Reference Research — Geospatial Cartography & 3D Data Visualization

**Project:** Big Data Fraud Detection for Crime and Law Enforcement Using Spark SQL  
**Date:** 29 November 2026  

---

## 1. Objective

Evaluate industry-standard 3D geospatial and 3D charting frameworks against the existing `React 18 + TypeScript + Vite + Three.js 0.170 + React Three Fiber 8.18 + Drei 9.122 + Recharts 2.15` stack to choose a clean, single-WebGL-context architecture without redundant rendering libraries.

---

## 2. Reference Architecture Study

### Reference A & B — deck.gl `GeoJsonLayer` & Examples Gallery
- **Studied Sources:** `https://deck.gl/docs/api-reference/layers/geojson-layer` and `https://deck.gl/examples`
- **Key Engineering Patterns Observed:**
  - **Extruded Choropleth Encoding (`extruded: true`):** Separates polygon footprint triangulation from scalar height accessors (`getElevation` + `elevationScale`) so height multipliers can adjust dynamically without mutating raw polygon coordinates.
  - **Crisp Boundary Strokes (`stroked: true`):** Renders clean boundary polylines separately from surface faces rather than naive triangle-edge wireframes.
  - **Picking & Interaction (`pickable: true`, `PickingInfo`):** Attaches feature identity cleanly to picked objects so hover tooltips and click selection work across extruded vertical faces as well as top caps.
  - **Camera Pitch (`pitch: 45°`):** Uses an oblique initial tilt so vertical extrusion depth is immediately legible rather than flat top-down views.
- **Fit Assessment:** Adding `@deck.gl/core` + `@deck.gl/layers` alongside `@react-three/fiber` would duplicate WebGL contexts and conflict with existing custom `CameraRig` + R3F scene graphs. Instead, we implement `GeoJsonLayer`'s unit-extrusion + separate roof stroke + pitch/bearing patterns natively inside Three.js/R3F.

### Reference C — Apache ECharts GL (`bar3D`, `scatter3D`, `lines3D`)
- **Studied Sources:** `https://echarts.apache.org/examples/en/index.html` and `https://github.com/ecomfe/echarts-gl`
- **Key Engineering Patterns Observed:**
  - **`bar3D` & `grid3D`:** Organizes 3D bars along structured categorical X × Y grids (e.g., *Jurisdiction × Year* or *Crime Domain × Year*) with Lambert shading (`shading: 'lambert'`), clean bounding coordinate cages, and visual value-to-color mapping.
  - **`scatter3D`:** Maps multi-dimensional numerical variables (`X, Y, Z, color, size`) inside a 3D bounding cube with interactive hover inspection.
  - **Architectural Limitation in React:** `echarts-gl` layers a legacy WebGL (`qtek`) context over ZRender 2D canvases and faces CPU mesh-generation slowdowns when paired alongside another WebGL engine. Because our app already runs **React Three Fiber + Three.js (`three@0.170.0`)** + **Recharts**, introducing `echarts-gl` would create a second WebGL runtime (`2+` GPU contexts per route transition) and bloat the bundle.
  - **Adopted Design Choice:** Adopt ECharts GL's disciplined `grid3D` visual encoding (true labeled bounding boxes, X/Z categorical axes, Lambert/standard shading, camera reset, interactive legends) implemented directly via Three.js (`InstancedMesh` / memoized geometries) + R3F, while keeping **Recharts** for sharp 2D charts.

### Reference D & E — Three.js & React Three Fiber (`ExtrudeGeometry`, `InstancedMesh`, Disposal)
- **Studied Sources:** `https://threejs.org/docs/` and `https://r3f.docs.pmnd.rs/`
- **Critical Engineering Findings Applied:**
  1. **Never rebuild `ExtrudeGeometry` on interaction:** `ExtrudeGeometry` runs shape earcut triangulation on CPU. Keeping unit-height geometry (`depth = 1.0`) memoized once per projected jurisdiction and scaling `mesh.scale.y` in `useFrame` drops year/slider updates from `O(vertices)` CPU rebuilds to `O(1)` matrix transform updates.
  2. **Polygon Vertex Simplification:** High-vertex coastlines (`116,391` vertices in unsimplified ADM1 GeoJSON) inflate triangulation cost. Applying topology-safe Douglas-Peucker simplification (while preserving all `18` holes, small UT islands, and all `36` jurisdictions) dramatically reduces GPU triangle count without distorting borders.
  3. **Use `LineSegments` on the Extruded Cap Perimeter Instead of `EdgesGeometry(extrude, 28)`:** Eliminates diagonal/vertical facet clutter on curved coastlines and reduces edge geometry buffer allocations.
  4. **Explicit GPU Resource Disposal & DPR Clamping:** All custom geometries/materials created via `new THREE.*` are explicitly disposed on unmount/change; `<Canvas dpr={[1, 1.5]} frameloop={visible ? 'always' : 'demand'}>` preserves GPU headroom.

### Reference F — India Geographic Boundaries
- **Studied Sources:** Survey of India (`https://surveyofindia.gov.in/`), DataMeet / `udit-001/india-maps-data`, and the repository's existing canonical file `frontend/public/geo/india-states.geojson` (geoBoundaries ADM1, CC BY 2.5 IN).
- **Dataset Evaluation:**
  - Inspected `frontend/public/geo/india-states.geojson` (`4,984.2 KB`, `36` features covering all `28` States and `8` Union Territories including post-2019 Ladakh / Jammu & Kashmir and merged Dadra & Nagar Haveli and Daman & Diu, plus coastal islands for Andaman & Nicobar and Lakshadweep and `18` interior enclaves/holes for Puducherry/coastal territories).
  - Verified exact `36 / 36` matching between GeoJSON features and `data/statewise_cyber_crimes_2020_2024.csv` after diacritic normalization (`Mahārāshtra` -> `Maharashtra`, etc.).
  - Projected using **Lambert Conic Conformal (`d3.geoConicConformal().parallels([12.5, 32.0]).rotate([-82, -22])`)**, matching Survey of India cartographic proportions, with **Polylabel (`polylabel`)** interior centroid placement for islands and concave states.

---

## 3. Selected Technical Architecture Decision

| Concern | Decision | Justification |
|---|---|---|
| **Single 3D WebGL Engine** | **Three.js `0.170` + React Three Fiber `8.18` + Drei `9.122`** | Already installed; avoids multi-WebGL-context overhead and bundle bloat from `deck.gl` / `echarts-gl`. |
| **3D India Map Geometry** | **Unit-Extruded GeoJSON (`depth = 1`) + Douglas-Peucker Simplified Polygons + Perimeter Cap Outlines** | Zero CPU re-triangulation on slider/year/mode changes; faithful 36-jurisdiction boundaries + holes. |
| **3D Analytics Engine** | **Custom R3F `grid3D`-style Scenes + Recharts 2D Pairings** | Combines ECharts GL's multi-axis analytical discipline with single-context WebGL disposal safety. |
| **India Boundary Source** | **Existing Validated `india-states.geojson` (Simplified Variant / Client Simplification)** | 36/36 exact jurisdiction coverage, open CC BY 2.5 IN license, includes Ladakh + merged DNH&DD + islands. |
