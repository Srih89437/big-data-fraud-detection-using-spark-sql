# Project Gap Analysis — Big Data Fraud Detection for Crime and Law Enforcement Using Spark SQL

**Audit Date:** 29 November 2026  
**Scope:** Full-stack codebase inspection of `c:\big-data-fraud-detection-using-spark-sql` prior to Phase 2–10 enhancements.  
**Academic Subject:** Big Data Tools & Techniques

---

## 1. Executive Audit Summary

The repository currently hosts two separate layers:
1. **Main Production Web Application (`backend/` + `frontend/`):** A FastAPI + PySpark 4.0.1 backend serving a React 18 + TypeScript + Three.js frontend (**FraudLens** / India Cyber Crime Intelligence Platform) across 8 routes (`Home`, `Overview`, `3D Map`, `State Dossier`, `National Analytics`, `Data Explorer`, `Dataset Studio`, `Specs & Methodology`).
2. **Legacy Prototype (`app.py` + `src/spark_engine.py` + `src/demo_data.py`):** A disconnected Streamlit script containing basic Spark SQL transaction outlier and duplicate-ID queries over synthetic demo CSVs (`data/demo/transactions.csv`, `data/demo/crime_records.csv`).

**Core Finding:** While the statewise cybercrime visualization platform (`2020–2024`, 36 Indian States/UTs) and 3D geospatial UI are mature and backed by real Spark SQL queries on `statewise_cyber_crimes_2020_2024.csv`, **actual fraud detection, suspicious-record investigation, interactive Spark SQL querying, crime-head/motive analytics (`india_cyber_crimes.csv`), and Spark-backed Dataset Studio processing are missing or disconnected from the FastAPI + React application.**

---

## 2. Detailed Layer-by-Layer Audit

### 2.1 Frontend Architecture & Existing Pages
| Route | Component | Current Implementation Status | Gap / Observation |
|---|---|---|---|
| `/` | `HomeLanding.tsx` | Implemented | Displays live `/api/overview`, `/api/states`, `/api/trends`; `chartBars` uses real state data when online, placeholder percentages if offline. |
| `/app` | `Overview.tsx` | Implemented | Real Spark SQL KPIs, States/UTs split, 5-year trajectory (`Volume`, `YoY %`, `3D Pillars`), 3D map preview, top-8 volume tiles. Lacks fraud-detection summary metrics. |
| `/app/map` | `IndiaMap3D.tsx`, `MapScene.tsx`, `StateMesh.tsx` | Implemented | 5 render modes (`prism`, `column`, `bubble`, `bar_matrix`, `choropleth`), camera presets, guided tour, compare mode, list fallback. |
| `/app/state/:code` | `StateIntelligence.tsx` | Implemented | Jurisdiction profile, rank, share, national mean ratio, 5-year bars, 3D highlight. Missing infrastructure join metrics & jurisdiction anomaly flags. |
| `/app/analytics` | `NationalAnalytics.tsx` | Implemented | 5-year national line, State/UT donut, top-15 bar, volume bands. Missing Crime Head (`Online Banking Fraud`, `UPI Fraud`, `OTP Fraud`, etc.), Cyber Motive, and Fraud Detection trend charts. |
| `/app/data` | `DataExplorer.tsx` | Implemented | 36-jurisdiction sortable/searchable table with sparklines & CSV/JSON export. |
| `/app/studio` | `DatasetStudio.tsx`, `DataPreviewTable.tsx`, `DatasetProfiler.tsx` | Partially Implemented | Lists/uploads CSV/JSON and renders 6 Three.js 3D visualizers, **but backend profiling and query aggregation run in pure Python instead of Apache Spark**, and there is no duplicate/missing-value remediation or compatible-schema fraud scan. |
| `/app/method` | `Methodology.tsx` | Implemented | Documents source provenance, limitations, and compute specs. |
| *(Missing)* | Fraud Detection & Investigation | **Missing** | No route/UI for running Spark SQL fraud detection rules, viewing flagged suspicious records, inspecting evidence, or managing investigation status / false-positive review. |
| *(Missing)* | Spark SQL Query Explorer | **Missing** | No interactive SQL editor, sample query catalog, execution telemetry (duration, row count, partitions), or live Spark SQL result table in the web app. |

### 2.2 Backend APIs & Processing Logic (`backend/main.py`, `backend/dataset_service.py`)
- **Implemented correctly (`backend/main.py`):**
  - `GET /api/health`, `GET /api/bootstrap`, `GET /api/years`, `GET /api/states`, `GET /api/overview`, `GET /api/matrix`, `GET /api/trends`, `GET /api/state/{state_name}`, `GET /api/state_trends/{state_name}`, `GET /api/geo/india_states`.
  - Uses `SparkSession.builder` (`local[*]`, `spark.sql.shuffle.partitions=4`, `spark.driver.memory=2g`), `FAILFAST` CSV ingestion, temp view `state_cyber_crimes`, 60-second in-memory TTL cache, and threadpool execution for sync handlers.
- **Partially implemented / Architectural gap (`backend/dataset_service.py`):**
  - Endpoints `/api/custom-datasets`, `/upload`, `/profile`, `/preview`, `/query`, `DELETE` use Python `csv.DictReader` and Python loops (`query_dataset`, `profile_dataset`) — **Apache Spark is never invoked in Dataset Studio.**
  - `backend/main.py` hardcodes `"engine": "Apache Spark SQL 3.5"` on lines 204 and 278 even though `.venv` runs **PySpark 4.0.1**.
- **Missing APIs:**
  - Fraud & suspicious-activity detection endpoints (`POST /api/fraud/detect`, `GET /api/fraud/summary`, `GET /api/fraud/records`).
  - Record investigation & review workflow endpoints (`GET /api/fraud/investigations/{record_id}`, `PATCH /api/fraud/investigations/{record_id}`).
  - Interactive read-only Spark SQL Query Explorer endpoint (`POST /api/sql/execute`, `GET /api/sql/catalog`).
  - Crime-head / motive / law analytics endpoints over `data/india_cyber_crimes.csv` and cross-dataset Spark SQL joins (`state_cyber_crimes` ⋈ `india_state_cyber_infrastructure.csv`).
  - Data quality & Spark performance telemetry endpoint (`GET /api/bigdata/telemetry`).

### 2.3 Apache Spark Configuration & SQL Transformations
- **Currently used Spark features:**
  - `SparkSession` initialization, `spark.read.csv(..., inferSchema=True)`, `df.cache()`, `createOrReplaceTempView`, simple `SELECT`, `SUM(CASE WHEN ...)`, `ORDER BY`, `LIMIT`, and single-column `F.lower(F.col(...)) == safe` filter.
- **Missing Big Data Tools & Techniques:**
  - **No multi-dataset Spark SQL joins** (e.g., joining state cybercrime registrations with `india_state_cyber_infrastructure.csv` to compute cases-per-cyber-police-station or budget/investigator load).
  - **No Spark SQL window functions** in the FastAPI backend (`RANK() OVER`, `LAG() OVER`, `AVG() OVER (PARTITION BY ...)`, `STDDEV_POP() OVER (PARTITION BY ...)`, running cumulative sums).
  - **No DataFrame data cleaning / preprocessing pipeline** exposed in FastAPI (`dropDuplicates`, null profiling/handling, type casting, `stack`/`unpivot` normalization).
  - **No explicit partitioning demonstration** (`repartition` / partition count inspection) or execution duration / row-throughput instrumentation.

### 2.4 Dataset Structure, Quality & Reliability
Inspection of `data/` revealed **7 CSV datasets**, only **1** of which is currently exposed in the main dashboard:

| Dataset File | Rows | Columns | Current Usage in Main App | Notes / Provenance |
|---|---|---|---|---|
| `data/statewise_cyber_crimes_2020_2024.csv` | 36 | `state_ut, category, 2020..2024` | Active (`state_cyber_crimes`) | Official PIB release 2287039 (Crime in India 2020–2024). Clean, zero nulls, 180 observations reconciled. |
| `data/india_cyber_crimes.csv` | 600 | `region, region_type, zone, year, indicator, unit, Crime Head, Cyber Motive, Law, Victim Type, SLL Act, value, quality, source` | **Unused** | Official Crime in India / Table 9A national breakdown (2015–2024) covering 53 crime heads (incl. `Online Banking Fraud`, `OTP Fraud`, `E-Wallet or UPI Fraud`, `Credit Card or Debit Card Fraud`, `Fraud Call or Vishing`, `Identity Theft`) and 21 cyber motives! |
| `data/demo/transactions.csv` | 1,001 | `transaction_id, account_id, amount, transaction_time, city` | **Unused in FastAPI** (only Streamlit) | Deterministic synthetic demo dataset (`seed=17`) with 1 duplicate ID (`TX00031`), high-value outliers (`70,000–150,000`), and multi-transaction account bursts. |
| `data/demo/crime_records.csv` | 600 | `case_id, crime_type, city, report_date, latitude, longitude` | **Unused in FastAPI** (only Streamlit) | Deterministic synthetic crime records (`seed=17`) across 6 crime types and 5 cities. |
| `data/custom_datasets/financial_fraud_surveillance.csv` | 288 | `Payment_Channel, Gateway_Tier, Month, Transaction_Volume_Millions, Flagged_Fraud_Attempts, Total_Defrauded_Amount_Lakhs, Automated_Recovery_Rate_Pct, Risk_Score` | Dataset Studio only (Python) | Synthetic seeded enterprise demo dataset (`seed=202`) for payment channel fraud surveillance. |
| `data/custom_datasets/global_cyber_threat_telemetry.csv` | 1,440 | `Date, Country, Threat_Type, Industry_Sector, Incident_Severity_Score, Attacks_Detected, Mean_Time_To_Detect_Min, Financial_Loss_USD_K, Containment_Status` | Dataset Studio only (Python) | Synthetic seeded telemetry (`seed=42`). |
| `data/custom_datasets/india_state_cyber_infrastructure.csv` | 36 | `state_ut, Cyber_Police_Stations, Cyber_Digital_Labs, Digital_Literacy_Index, Broadband_Penetration_Pct, Annual_Cyber_Budget_Cr, Specialist_Investigators, Citizen_Awareness_Campaigns` | Dataset Studio only (Python) | Synthetic seeded infrastructure metrics (`seed=101`) covering all 36 jurisdictions — ideal for Spark SQL joins with `state_cyber_crimes` (with clear synthetic provenance disclosure!). |

**Important Provenance Finding:**
- Only `statewise_cyber_crimes_2020_2024.csv` and `india_cyber_crimes.csv` are official Crime in India / PIB statistics.
- `transactions.csv`, `crime_records.csv`, and the 3 files in `data/custom_datasets/` are synthetic seeded demonstration datasets (`src/demo_data.py`, `seed_demo_datasets()`). They have **no ground-truth fraud confirmation labels**, meaning detection results must be clearly labeled as **algorithmically flagged suspicious records for analyst review**, never claimed as confirmed fraud or given fabricated precision/accuracy percentages.

### 2.5 Existing Fraud Detection Functionality
- **In `backend/main.py` + `frontend/`:** **None.** The main platform only displays aggregate registered cybercrime counts by state/year.
- **In `src/spark_engine.py` (legacy Streamlit):** Minimal 2-rule check (`COUNT(*) > 1` duplicate `transaction_id`, `amount > mean + 3*stddev`) on `transactions.csv` only. Lacks:
  - Velocity / burst detection (`LAG` window over `account_id` + `transaction_time`)
  - City-level statistical outlier detection (`PARTITION BY city` window)
  - Configurable rule thresholds
  - Fraud category classification
  - Risk/severity scoring and explainable multi-reason tagging
  - Investigation workflow & false-positive tracking
  - Cross-jurisdiction surge/spike anomaly detection on `statewise_cyber_crimes_2020_2024.csv`

### 2.6 Performance, Error Handling & Integration
- `backend/main.py` startup warms Spark in a daemon thread (`lifespan`), taking ~20s cold start; `/api/health` returns 503 if Spark isn't ready yet, while `frontend/src/lib/api.ts` handles retries via `App.tsx` countdown.
- Frontend `HomeLanding.tsx` has static fallback labels (`chartBars` mock array when `states.length === 0`) and hardcoded `"Spark 4.0"` / `"36"` stats; these should explicitly surface live Spark metrics and never disguise offline fallback as live data.
- `README.md` and `docs/` do not yet document the Spark SQL fraud detection engine, SQL Explorer, investigation workflow, or complete Big Data architecture.

---

## 3. Classification Summary

| Category | Items |
|---|---|
| **Already Implemented Correctly** | FastAPI + Spark 4.0.1 statewise totals pipeline (`180` observations reconciled), 8-route React UI (`FraudLens`), 3D India Map (`5` modes, presets, tour, compare, list fallback), State Dossier, Data Explorer with sanitized CSV/JSON exports, `⌘K` Command Palette. |
| **Partially Implemented** | Dataset Studio (runs in pure Python instead of Spark), `src/spark_engine.py` (2-rule Spark SQL logic trapped in legacy Streamlit app), `data/india_cyber_crimes.csv` (present on disk but unused by API/UI). |
| **Missing** | Spark SQL Fraud & Suspicious-Activity Detection Engine, Fraud Classification (`india_cyber_crimes.csv` + transaction/channel rules), Investigation & False-Positive Review Workflow, Interactive Spark SQL Query Explorer, Spark Joins & Window Functions in FastAPI, Spark-backed Dataset Studio cleaning/duplicate detection/fraud compatibility checks, Academic Documentation suite (7 docs). |
| **Simulated / Hardcoded to Fix** | `backend/main.py` engine string says `"Apache Spark SQL 3.5"` instead of dynamic `spark().version`; `HomeLanding.tsx` falls back to synthetic chart bar heights when offline instead of showing an explicit offline empty state; `seed_demo_datasets()` & `transactions.csv` need explicit "Synthetic Demonstration Dataset" provenance badges in UI & docs. |

---

## 4. Implementation Roadmap (Phases 2–10)

1. **Create `backend/fraud_engine.py` (Pure PySpark & Spark SQL):**
   - Load and register unified Spark temp views (`state_cyber_crimes`, `state_crime_long`, `india_crime_heads`, `transactions_raw`, `crime_records`, `state_infrastructure`, `financial_fraud_surveillance`).
   - Run configurable multi-rule Spark SQL fraud & suspicious-activity detection on `transactions_raw` (and compatible uploaded CSVs): Z-score amount outlier, city-relative Z-score (`PARTITION BY city`), duplicate `transaction_id` (`COUNT(*) OVER`), rapid account velocity (`LAG` window within configurable minutes), and round-amount high-value structuring.
   - Classify detected records into evidence-supported categories (`Online Transaction Anomaly`, `Duplicate / Replay Pattern`, `High-Velocity Account Burst`, `High-Value Structuring`, plus NCRB `india_cyber_crimes.csv` fraud head classification: `Online Banking Fraud`, `E-Wallet or UPI Fraud`, `OTP Fraud`, `Credit/Debit Card Fraud`, `Fraud Call or Vishing`, `Marketing or Investment Fraud`, `Identity Theft`) and jurisdiction YoY surge detection (`LAG` over `state_crime_long`).
   - Track record-level investigations and false-positive markings in `data/investigations.json` with zero fabricated evidence.
2. **Create `backend/sql_explorer.py` & Upgrade `backend/dataset_service.py` to PySpark:**
   - Safe read-only Spark SQL execution (`SELECT` / `WITH` only), returning columns, rows, duration (`ms`), processed count, Spark partitions, and curated sample queries.
   - Replace pure-Python Dataset Studio profiling/querying with real PySpark DataFrame cleaning (null counts, duplicate detection, type inference, Spark SQL aggregations, and schema-checked fraud scan compatibility).
3. **Add Frontend Pages & Enhance Existing Ones (`frontend/`):**
   - **Fraud Detection & Investigation** (`/app/fraud`): Configurable rule sliders, Spark execution metrics, severity/category breakdown, suspicious records queue, and full investigation drawer (supporting fields + status workflow + analyst notes + false-positive tagging).
   - **Spark SQL Explorer** (`/app/sql`): Live SQL editor, curated sample queries across all views/joins/windows, execution duration & partition telemetry, and sortable result grid.
   - **National Analytics & Law Enforcement Intelligence Enhancements**: Integrate `india_cyber_crimes.csv` Crime Head & Cyber Motive analytics + Jurisdiction Risk Prioritization table (`state_cyber_crimes` ⋈ `state_infrastructure` via Spark SQL).
   - **Dataset Studio**: Show Spark DataFrame cleaning stats (nulls, duplicates removed/detected), schema compatibility badge for fraud detection, and one-click Spark fraud scan on compatible CSVs.
4. **Technical Validation & Academic Documentation:**
   - Run live Spark SQL tests, API reconciliation tests, Vitest unit tests, TypeScript check, and Vite production build.
   - Author all 7 required academic documents.
