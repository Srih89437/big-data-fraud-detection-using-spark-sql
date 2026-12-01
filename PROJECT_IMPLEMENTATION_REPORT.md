# Project Implementation Report — Big Data Fraud Detection for Crime and Law Enforcement Using Spark SQL

**Academic Subject:** Big Data Tools & Techniques  
**Project Title:** Big Data Fraud Detection for Crime and Law Enforcement Using Spark SQL  
**Report Date:** 29 November 2026  

---

## 1. Problem Statement & Objectives

Cyber-enabled financial fraud and digital crime across India grew from `50,035` registered cases in `2020` to `101,928` cases in `2024` across 36 jurisdictions (`statewise_cyber_crimes_2020_2024.csv`). While the initial repository rendered statewise totals on a 3D map, it lacked Spark-backed suspicious-activity detection, interactive Spark SQL querying, statutory crime-head fraud classification, cross-dataset law-enforcement decision support, and Spark-driven CSV profiling.

**Objectives Achieved:**
1. Inspect existing architecture and identify concrete gaps (`PROJECT_GAP_ANALYSIS.md`).
2. Build a configurable Apache Spark SQL multi-rule fraud & suspicious-activity detection engine (`backend/fraud_engine.py`, `/app/fraud`) with analyst investigation & false-positive review.
3. Build a validated read-only Spark SQL Query Explorer (`backend/sql_explorer.py`, `/app/sql`).
4. Upgrade Dataset Studio (`backend/dataset_service.py`) to profile, clean, audit duplicates, check schema compatibility, and aggregate custom datasets directly inside Apache Spark.
5. Add official Crime Head / Cyber Motive analytics (`india_cyber_crimes.csv`) and Law Enforcement Risk Prioritization via Spark SQL joins (`state_crime_long LEFT JOIN state_infrastructure`) while keeping data provenance strictly transparent.

---

## 2. System Summary & Enhancements Delivered

### 2.1 Existing Functionality Preserved
- Multi-page FraudLens dark telemetry UI (`/`, `/app`, `/app/map`, `/app/state/:code`, `/app/analytics`, `/app/data`, `/app/studio`, `/app/method`).
- Interactive 3D India geospatial radar across 36 States & Union Territories (all 5 render modes, camera presets, compare mode, accessible table fallback).
- Official PIB / Crime in India API reconciliation (`/api/health`, `/api/bootstrap`, `/api/overview`, `/api/states`, `/api/matrix`, `/api/trends`, `/api/state/{name}`).

### 2.2 New & Upgraded Modules Implemented
- **`backend/fraud_engine.py`:** Registers 9 Spark SQL temp views, runs 5 configurable Spark SQL Window rules (`COUNT OVER`, `AVG/STDDEV_POP OVER`, city Z-score, `LAG` velocity bursts, structuring), assigns categories/severities/reasons, persists analyst review statuses (`data/investigations.json`), queries Table 9A Crime Heads, and executes cross-dataset law-enforcement joins.
- **`backend/sql_explorer.py`:** Single-statement read-only SQL validator (`SELECT` / `WITH` only, keyword blocklist) + execution engine returning partitions, duration, schema, and bounded rows alongside 7 sample queries.
- **`backend/dataset_service.py`:** Added `load_dataset_spark()`, `profile_dataset_spark()`, and `query_dataset_spark()` computing exact duplicates, null ratios, percentile medians, standard deviations, and honest fraud-detection schema compatibility.
- **`backend/main.py`:** Updated engine strings from hardcoded `"3.5"` to live `spark().version`, warmed all 9 views on startup, routed Studio profiling/queries through Spark, and added `/api/fraud/*`, `/api/sql/*`, `/api/analytics/crime-heads`, `/api/intelligence/jurisdictions`, and `/api/bigdata/telemetry`.
- **`frontend/src/`:** Created `FraudDetection.tsx` (`/app/fraud`), `SparkSqlExplorer.tsx` (`/app/sql`), extended `NationalAnalytics.tsx`, `Overview.tsx`, `DatasetStudio.tsx`, `DatasetProfiler.tsx`, `Sidebar.tsx`, `CommandPalette.tsx`, `App.tsx`, `types.ts`, `api.ts`, and `styles.css`.

---

## 3. Experimental Validation & Observed Results

| Verification Check | Scope & Conditions | Observed Result |
|---|---|---|
| **TypeScript Type Check (`npx tsc --noEmit`)** | Entire `frontend/src` codebase | **0 errors** |
| **Frontend Unit Tests (`npm test` / Vitest)** | `frontend/src/lib/api.test.ts` | **2 / 2 passed** |
| **Vite Production Bundle (`npx vite build`)** | Full SPA + Three.js chunks | **Built cleanly (`1.43s`)**, all 7 checked preview routes returned **HTTP 200** |
| **Reconciliation Suite (`tests/test_api_reconciliation.py`)** | Live `uvicorn` + Spark SQL `4.0.1` on `http://127.0.0.1:8000` | **5 / 5 passed** (`101,928` total cases, 36 jurisdictions) |
| **Spark Fraud & SQL Suite (`tests/test_fraud_and_sql.py`)** | Live `uvicorn` + Spark SQL `4.0.1` (`24/1001` flagged in `2,124.9 ms`, investigation `PATCH`, `DROP` guard `400`, Table 9A & `LEFT JOIN`, Spark CSV upload + duplicate audit) | **6 / 6 passed** |

---

## 4. Known Limitations & Future Enhancements

1. **Absence of Ground-Truth Transaction Fraud Labels:** `transactions.csv` contains synthetic unlabelled transactions (`seed=17`). Flagged records represent statistical/behavioral anomalies, so supervised accuracy/ROC metrics cannot be claimed unless labelled ground-truth data is supplied.
2. **Local Cluster Mode (`local[*]`):** Current execution uses Spark standalone local threads inside FastAPI; deploying on Spark Standalone, YARN, or Kubernetes requires changing only `SparkSession` master/cluster config.
3. **Synthetic Infrastructure Benchmarks:** `india_state_cyber_infrastructure.csv` uses demonstration figures paired with official PIB FIR totals; replacing it with audited NCRB police infrastructure data requires zero code changes (`DROP-IN CSV`).
4. **Windows PySpark Socket Sandbox Constraint:** Running PySpark JVM + FastAPI on Windows requires network/loopback socket permissions outside restricted terminal sandboxes.
5. **Future Work:** Spark Structured Streaming for real-time Kafka transaction ingestion, supervised MLlib GBT/Random Forest models trained on labeled banking datasets, and role-based authentication for case investigators.
