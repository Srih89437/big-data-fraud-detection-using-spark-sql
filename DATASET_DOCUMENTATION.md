# Dataset Documentation & Data Provenance

The platform manages **7 datasets** stored under `data/` with strict separation between **official Indian crime statistics** and **synthetic demonstration datasets**.

---

## 1. Complete Dataset Inventory

| Dataset Path | Records | Columns | Origin / Provenance | Spark SQL View(s) | Primary Purpose |
|---|---|---|---|---|---|
| `data/statewise_cyber_crimes_2020_2024.csv` | `36` | `state_ut, category, 2020, 2021, 2022, 2023, 2024` | **Official:** Crime in India; Press Information Bureau Release 2287039 | `state_cyber_crimes`, `state_crime_long` (`180` rows) | 36-jurisdiction KPIs, 3D India Map, State Dossiers, Explorer Matrix |
| `data/india_cyber_crimes.csv` | `600` | `region, region_type, zone, year, indicator, unit, Crime Head, Cyber Motive, Law, Victim Type, SLL Act, value, quality, source` | **Official:** Crime in India / Table 9A (`2015–2024`) | `india_crime_heads` | Statutory Crime Head, Cyber Motive & Fraud Domain analytics |
| `data/demo/transactions.csv` | `1,001` | `transaction_id, account_id, amount, transaction_time, city` | **Synthetic Demo (`src/demo_data.py`, `seed=17`)** — no fraud ground-truth column | `transactions_raw`, `suspicious_transactions` | Demonstrating Spark SQL Window fraud/anomaly detection |
| `data/demo/crime_records.csv` | `600` | `case_id, crime_type, city, report_date, latitude, longitude` | **Synthetic Demo (`src/demo_data.py`, `seed=17`)** | `crime_records` | Demonstrating schema parsing, date normalization & deduplication |
| `data/custom_datasets/india_state_cyber_infrastructure.csv` | `36` | `state_ut, Cyber_Police_Stations, Cyber_Digital_Labs, Digital_Literacy_Index, Broadband_Penetration_Pct, Annual_Cyber_Budget_Cr, Specialist_Investigators, Citizen_Awareness_Campaigns` | **Synthetic Seeded Demo (`seed=101`)** | `state_infrastructure` | Cross-dataset Spark SQL `LEFT JOIN` & Studio 3D Map |
| `data/custom_datasets/financial_fraud_surveillance.csv` | `288` | `Payment_Channel, Gateway_Tier, Month, Transaction_Volume_Millions, Flagged_Fraud_Attempts, Total_Defrauded_Amount_Lakhs, Automated_Recovery_Rate_Pct, Risk_Score` | **Synthetic Seeded Demo (`seed=202`)** | `financial_fraud_surveillance` | Payment channel fraud surveillance in SQL Explorer & Studio |
| `data/custom_datasets/global_cyber_threat_telemetry.csv` | `1,440` | `Date, Country, Threat_Type, Industry_Sector, Incident_Severity_Score, Attacks_Detected, Mean_Time_To_Detect_Min, Financial_Loss_USD_K, Containment_Status` | **Synthetic Seeded Demo (`seed=42`)** | `global_cyber_threat_telemetry` | Enterprise threat exploration in SQL Explorer & Studio |

---

## 2. Reconciled Official Figures (`statewise_cyber_crimes_2020_2024.csv`)

Verified continuously by `tests/test_api_reconciliation.py`:
- **National Totals:** `50,035` (`2020`) → `52,974` (`2021`) → `65,893` (`2022`) → `86,420` (`2023`) → `101,928` (`2024`)
- **2024 Constitutional Split:** `101,118` across `28` States + `810` across `8` Union Territories = `101,928` (`36` jurisdictions)
- **Top 2024 States:** Telangana (`27,230`), Karnataka (`21,993`), Uttar Pradesh (`11,073`), Maharashtra (`9,922`)

## 3. Official Table 9A Fraud Domain Totals (`india_cyber_crimes.csv`)

Aggregated live by Spark SQL via `/api/analytics/crime-heads`:
- `Financial & Online Transaction Fraud`: `76` entries / `374,717` cases
- `Cyber Intrusion & System Attack`: `64` entries / `250,930` cases
- `Cyber Harassment & Content Offences`: `101` entries / `99,883` cases
- `Identity & Impersonation Fraud`: `32` entries / `51,386` cases
- `Other / Aggregate Cybercrime`: `114` entries / `44,459` cases

---

## 4. Preprocessing & Data Quality Controls in Apache Spark

1. **Duplicate Detection & Removal:** `profile_dataset_spark()` computes `distinct_row_count = df.dropDuplicates().count()` and `duplicate_row_count = row_count - distinct_row_count` on every Dataset Studio CSV/TSV/JSON/JSONL upload; `crime_records` deduplicates on `case_id`.
2. **Missing Value & Null Auditing:** `profile_dataset_spark()` computes exact non-empty/non-`"null"` counts per column in a single Spark `.agg(...)` pass and outputs `null_count` and `null_percentage`.
3. **Type Normalization:** Numeric strings are cast cleanly via `.cast("double")` / `.cast("bigint")`, timestamps parsed with `F.to_timestamp()`, and invalid transaction rows lacking numeric `amount` dropped before statistical Z-score computation.
4. **CSV Injection Defense:** Both `DataExplorer` and `SparkSqlExplorer` sanitize exported cells prefixed with `=`, `+`, `-`, `@`, tab, or carriage return and prepend a UTF-8 BOM (`\uFEFF`).
