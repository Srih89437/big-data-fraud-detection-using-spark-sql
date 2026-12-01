# Project Architecture — Big Data Fraud Detection for Crime and Law Enforcement Using Spark SQL

**Project Title:** Big Data Fraud Detection for Crime and Law Enforcement Using Spark SQL  
**Academic Subject:** Big Data Tools & Techniques  
**Platform Identity:** FraudLens — India Cyber Crime Intelligence & Spark SQL Fraud Analytics Platform  

---

## 1. Architectural Overview

The system follows a decoupled three-tier analytical architecture combining distributed Apache Spark SQL processing on the backend with an interactive WebGL + React analytical UI on the frontend. All quantitative aggregations, statistical Z-score rules, window computations, multi-dataset joins, CSV quality audits, and ad-hoc SQL queries execute inside Apache Spark (`PySpark 4.0.1`), rather than in browser JavaScript or pure-Python loops.

```
+-------------------------------------------------------------------+
|                   Presentation Layer (React 18 + TS)              |
|  Home (/) · Overview (/app) · 3D Map (/app/map) · Dossier         |
|  National Analytics (/app/analytics) · Data Explorer (/app/data)  |
|  Dataset Studio 3D (/app/studio) · Fraud Engine (/app/fraud)      |
|  Spark SQL Explorer (/app/sql) · Specs (/app/method)              |
+----------------------------------+--------------------------------+
                                   | HTTP + JSON / Multipart CSV
                                   v
+-------------------------------------------------------------------+
|                   Application API Layer (FastAPI)                 |
|  backend/main.py — Lifespan warmup, CORS, validation, routes      |
|  - State/National APIs (/api/overview, /states, /matrix, /trends) |
|  - Fraud & Investigation (/api/fraud/detect, /investigations)     |
|  - Interactive SQL (/api/sql/catalog, /api/sql/execute)           |
|  - Intelligence & Telemetry (/api/analytics/crime-heads,          |
|    /api/intelligence/jurisdictions, /api/bigdata/telemetry)       |
|  - Dataset Studio Spark APIs (/api/custom-datasets/*)             |
+----------------------------------+--------------------------------+
                                   | PySpark DataFrame API & SQL DAG
                                   v
+-------------------------------------------------------------------+
|               Distributed Engine (Apache Spark SQL 4.0.1)         |
|  backend/fraud_engine.py · backend/sql_explorer.py                |
|  backend/dataset_service.py                                       |
|  Registered Cached Temp Views (9 Views across 7 CSV Datasets)     |
|  Window Functions · Repartitioning · Cross-Dataset Joins          |
+----------------------------------+--------------------------------+
                                   | File Ingestion & State Storage
                                   v
+-------------------------------------------------------------------+
|                     Data & Persistence Layer                      |
|  data/statewise_cyber_crimes_2020_2024.csv (Official PIB 2287039) |
|  data/india_cyber_crimes.csv (Official Table 9A)                  |
|  data/demo/transactions.csv & crime_records.csv (Synthetic Demo)  |
|  data/custom_datasets/*.csv (Demo & User-Uploaded CSV/TSV/JSON)   |
|  data/investigations.json (Analyst Review Persistence Store)      |
+-------------------------------------------------------------------+
```

---

## 2. Backend Module Structure

| File | Primary Responsibility | Key Functions / Endpoints |
|---|---|---|
| `backend/main.py` | FastAPI lifecycle, Spark session singleton (`local[*]`, `spark.sql.shuffle.partitions=4`, `spark.driver.memory=2g`), caching, and REST endpoints | `lifespan`, `spark()`, `health()`, `bootstrap()`, `detect_fraud_post()`, `patch_fraud_investigation()`, `sql_catalog()`, `sql_execute()`, `analytics_crime_heads()`, `intelligence_jurisdictions()`, `bigdata_telemetry()` |
| `backend/fraud_engine.py` | Registers all 9 Spark SQL temp views; runs multi-rule Spark SQL Window fraud detection; manages analyst investigation state; executes Table 9A and Law Enforcement Join queries | `ensure_all_spark_views()`, `check_fraud_schema_compatibility()`, `run_fraud_detection()`, `update_investigation()`, `get_crime_head_analytics()`, `get_jurisdiction_intelligence()`, `get_bigdata_telemetry()` |
| `backend/sql_explorer.py` | Validates read-only `SELECT` / `WITH` SQL statements, blocks mutating DDL/DML keywords, executes queries on Spark views, and reports partition/timing metadata | `validate_readonly_sql()`, `execute_readonly_sql()`, `get_sql_catalog()`, `SAMPLE_QUERIES` |
| `backend/dataset_service.py` | Loads CSV/TSV/JSON/JSONL into Apache Spark DataFrames for missing-value, duplicate-row, min/max/avg/median/stddev profiling and 3D chart aggregations | `load_dataset_spark()`, `profile_dataset_spark()`, `query_dataset_spark()`, `seed_demo_datasets()` |

---

## 3. Registered Apache Spark SQL Catalog Views

Measured live via `/api/bigdata/telemetry` on Apache Spark `4.0.1`:

| Temp View | Source File | Rows | Columns | Partitions | Purpose |
|---|---|---|---|---|---|
| `state_cyber_crimes` | `data/statewise_cyber_crimes_2020_2024.csv` | 36 | 7 | 1 | Wide table of official FIR registrations (2020–2024) |
| `state_crime_long` | Unpivoted `state_cyber_crimes` via SQL `STACK` | 180 | 8 | 4 | Longitudinal state/year panel with Window `LAG`, `RANK`, YoY %, and share % |
| `india_crime_heads` | `data/india_cyber_crimes.csv` | 600 | 6 | 1 | Official Table 9A entries mapped into cybercrime/fraud domains |
| `transactions_raw` | `data/demo/transactions.csv` | 1,001 | 6 | 4 | Hash-partitioned (`repartition(4, F.col("city"))`) synthetic transaction log |
| `suspicious_transactions` | Derived via `_build_suspicious_transactions_df()` | 1,001 | — | 1 | Window-scored transaction view with Z-scores, velocity gaps, risk scores, and reasons |
| `crime_records` | `data/demo/crime_records.csv` | 600 | 6 | 4 | Deduplicated (`dropDuplicates(["case_id"])`) synthetic crime incident log |
| `state_infrastructure` | `data/custom_datasets/india_state_cyber_infrastructure.csv` | 36 | 8 | 1 | Seeded synthetic state cyber-station/investigator capacity table |
| `financial_fraud_surveillance` | `data/custom_datasets/financial_fraud_surveillance.csv` | 288 | 8 | 1 | Seeded payment channel fraud surveillance metrics |
| `global_cyber_threat_telemetry` | `data/custom_datasets/global_cyber_threat_telemetry.csv` | 1,440 | 9 | 1 | Seeded multi-country incident telemetry |

---

## 4. Frontend Module Structure (`frontend/src/`)

| Route | Component | Backend API Integration |
|---|---|---|
| `/` | `components/HomeLanding.tsx` | `/api/overview`, `/api/states`, `/api/trends` |
| `/app` | `components/Overview.tsx` | `/api/overview`, `/api/states`, `/api/trends`, `/api/fraud/detect`, `/api/bigdata/telemetry` |
| `/app/map` | `map/IndiaMap3D.tsx`, `map/MapScene.tsx`, `map/StateMesh.tsx` | `/api/states`, `/api/geo/india_states` |
| `/app/state/:code` | `components/StateIntelligence.tsx` | `/api/state/{name}`, `/api/states`, `/api/overview`, `/api/trends` |
| `/app/analytics` | `components/NationalAnalytics.tsx` | `/api/states`, `/api/trends`, `/api/analytics/crime-heads`, `/api/intelligence/jurisdictions` |
| `/app/data` | `components/DataExplorer.tsx` | `/api/matrix`, `/api/states` |
| `/app/studio` | `studio/DatasetStudio.tsx`, `studio/DatasetProfiler.tsx`, `studio/DataPreviewTable.tsx` | `/api/custom-datasets`, `/upload`, `/profile`, `/preview`, `/query` |
| `/app/fraud` | `components/FraudDetection.tsx` | `/api/fraud/detect`, `/api/fraud/investigations/{record_id}`, `/api/custom-datasets` |
| `/app/sql` | `components/SparkSqlExplorer.tsx` | `/api/sql/catalog`, `/api/sql/execute` |
| `/app/method` | `components/Methodology.tsx` | Static methodology & source provenance |

---

## 5. Security, Honest Classification & Decision-Support Boundaries

1. **Read-Only SQL Guardrail (`backend/sql_explorer.py`):** `validate_readonly_sql()` strips SQL comments, rejects multi-statement semicolons, enforces `SELECT` or `WITH` prefix, and blocks mutating keywords (`DROP`, `DELETE`, `INSERT`, `UPDATE`, `ALTER`, `CREATE`, `TRUNCATE`, `MERGE`, `REPLACE`, `GRANT`, `REVOKE`, `CALL`, etc.).
2. **Ground-Truth Label Transparency:** Both `run_fraud_detection()` responses (`is_confirmed_fraud_label: false`) and the Fraud Engine banner explicitly notify users that flagged records are **algorithmic statistical/behavioral anomalies requiring human analyst verification**, never confirmed fraud labels.
3. **Analytical Decision-Support Framing:** Law-enforcement prioritization (`get_jurisdiction_intelligence`) explicitly states that it is an analytical decision-support aid combining official crime volume with seeded demonstration capacity figures, not a live law-enforcement dispatch integration.
