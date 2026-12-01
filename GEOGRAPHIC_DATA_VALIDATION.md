# Geographic Data Validation Report

**Canonical Boundary File:** `frontend/public/geo/india-states.geojson` (`5,103,789` bytes / `4,984.2 KB`)  
**Source & License:** geoBoundaries India ADM1 (`CC BY 2.5 IN`), analytically aligned with Survey of India cartographic proportions  
**Validation Suite:** `frontend/src/lib/geo.test.ts` (Vitest) + Python inspection script  

---

## 1. Jurisdictional Coverage (`36 / 36`)

Automated checks confirmed an exact 1-to-1 match between the GeoJSON features and the 36 administrative entities in `data/statewise_cyber_crimes_2020_2024.csv`:

- **Total GeoJSON Features:** `36`
- **States:** `28` (`0` missing, `0` duplicates)
- **Union Territories:** `8` (`0` missing, `0` duplicates — includes Ladakh, Jammu & Kashmir, and merged Dadra & Nagar Haveli and Daman & Diu)
- **Diacritic & Legacy Alias Normalization (`src/lib/geo.ts`):** `stripDiacritics()` (`NFD` + `\p{M}`) + `ALIASES` converts `Mahārāshtra` → `Maharashtra`, `Gujarāt` → `Gujarat`, `Rājasthān` → `Rajasthan`, `Telangāna` → `Telangana`, `Dādra and Nagar Haveli and Damān and Diu` → `Dadra and Nagar Haveli and Daman and Diu`, `Chandīgarh` → `Chandigarh`, `Ladākh` → `Ladakh`, `Jammu and Kashmīr` → `Jammu and Kashmir`, etc.

---

## 2. MultiPolygon, Islands & Interior Holes Handling

- **Geometry Types:** `Polygon` and `MultiPolygon`
- **MultiPolygon Territories (`10`):** `Puducherry`, `Mahārāshtra`, `Lakshadweep`, `Uttar Pradesh`, `Tamil Nādu`, `Gujarāt`, `West Bengal`, `Andhra Pradesh`, `Dādra and Nagar Haveli and Damān and Diu`, `Andaman and Nicobar Islands`
- **Interior Holes / Enclaves Preserved:** `18` interior rings parsed into `THREE.Shape.holes` (`geometry.ts`) and rendered cleanly along both extruded cap surfaces and perimeter `LineSegments`.
- **Coastline & Island Fidelity:** `outers` loops over every MultiPolygon island ring (e.g., Andaman & Nicobar Islands, Lakshadweep islands, coastal enclaves), ensuring disconnected territories extrude and pick as part of their parent jurisdiction.
- **Coordinate Projection & Centroids:** Uses `d3.geoConicConformal().parallels([12.5, 32.0]).rotate([-82, -22])` and `polylabel` interior centroids so markers/pins fall strictly inside curved polygons and primary islands.

---

## 3. Simplification Integrity Check (Measured via `geo.test.ts`)

Applying planar iterative Douglas-Peucker simplification (`tolerance = 0.35` in Lambert projected units, minimum ring floor `>= 4` vertices) yielded:
- **Raw GeoJSON Vertices:** `116,391`
- **Simplified Vertices:** `11,492` (**90.1% vertex reduction**)
- **Holes Preserved After Simplification:** `18 / 18`
- **Three.js Unit Extrusion + Perimeter Buffer Generation (All 36 Regions):** Completed in `225 ms` inside Vitest (`src/lib/geo.test.ts`).
