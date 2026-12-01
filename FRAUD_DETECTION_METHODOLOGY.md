# Fraud & Suspicious Activity Detection Methodology

**Module:** `backend/fraud_engine.py` · **UI Route:** `/app/fraud` (`frontend/src/components/FraudDetection.tsx`)  

---

## 1. Design Philosophy & Ground-Truth Disclaimer

The transaction datasets analyzed by the engine (`data/demo/transactions.csv`, and compatible user CSVs without explicit `label`/`is_fraud` ground-truth columns) are **unlabeled behavioral logs**. Accordingly:

- The engine **never claims confirmed fraud accuracy, precision, recall, or F1-score** on unlabeled data.
- Every flagged row carries `"is_confirmed_fraud_label": false` and `"classification_label_type": "Algorithmically Flagged (Requires Human Review)"`.
- Confirmed vs benign separation occurs through the **Investigation & Review Workflow** (`OPEN`, `UNDER_REVIEW`, `ESCALATED`, `VERIFIED_SUSPICIOUS`, `FALSE_POSITIVE`).

---

## 2. Five Configurable Spark SQL Detection Rules

All five rules are computed over Spark DataFrames in `_build_suspicious_transactions_df()` using configurable thresholds supplied via `/api/fraud/detect`:

| Rule | Default Threshold | Spark SQL Window / Predicate | Risk Weight (`risk_score` cap 100) | Detection Category Assigned |
|---|---|---|---|---|
| **Duplicate Transaction ID Replay** | `enable_duplicate_check = True` | `COUNT(*) OVER (PARTITION BY transaction_id) > 1` | `+55` | `Duplicate / Replay Transaction Pattern` |
| **Global Amount Z-Score Outlier** | `z_threshold = 2.8` | `(amount - AVG(amount) OVER ()) / STDDEV_POP(amount) OVER () >= z_threshold` | `+40` | `Online Transaction High-Value Anomaly` |
| **City-Relative Z-Score Outlier** | `city_z_threshold = 2.4` | `(amount - AVG(amount) OVER (PARTITION BY city)) / STDDEV_POP(amount) OVER (PARTITION BY city) >= city_z_threshold` | `+25` | `Regional Spend Outlier` |
| **Rapid Account Velocity Burst** | `velocity_window_minutes = 20` | `(UNIX_TIMESTAMP(transaction_ts) - UNIX_TIMESTAMP(LAG(transaction_ts) OVER (PARTITION BY account_id ORDER BY transaction_ts))) / 60.0 <= 20` | `+30` | `High-Velocity Account Burst` |
| **High-Value Round Structuring** | `enable_structuring_check = True` | `amount >= 50000 AND MOD(CAST(amount AS BIGINT), 1000) = 0` | `+20` | `High-Value Structuring Pattern` |

Multi-rule combinations assign **`Combined Replay + High-Value Anomaly`** when both duplicate ID and global outlier fire simultaneously, and concatenate exact quantitative explanations into `detection_reason` (e.g., `"Amount Z-score 5.21 >= 2.8 (global avg 7347)"`).

---

## 3. Severity Tiers & Statutory Fraud Domain Mapping

### 3.1 Transaction Severity Mapping
- `CRITICAL`: `risk_score >= 70`
- `HIGH`: `40 <= risk_score < 70`
- `MEDIUM`: `25 <= risk_score < 40`
- `LOW`: `0 < risk_score < 25`

### 3.2 Measured Results on `data/demo/transactions.csv` (Default Parameters)
Verified against `/api/fraud/detect`:
- **Records Processed:** `1,001` (`global avg = 7,346.55`, `stddev_pop = 11,813.01`, `max = 142,002.26`)
- **Suspicious Records Flagged:** `24` (`2.4%`, total flagged amount `1,449,086.4`)
- **Category Breakdown:**
  - `Online Transaction High-Value Anomaly`: `12` records (`1,257,217.31`)
  - `High-Velocity Account Burst`: `10` records (`87,973.24`)
  - `Duplicate / Replay Transaction Pattern`: `2` records (`103,895.85` for duplicate ID `TX00031`)
- **Severity Breakdown:** `1 CRITICAL`, `13 HIGH`, `10 MEDIUM`

### 3.3 Official Cybercrime Domain Classification (`india_cyber_crimes.csv`)
In parallel with transaction anomaly scoring, `ensure_all_spark_views()` classifies official Table 9A Crime Heads (`600` records) using rule-based Spark SQL `CASE WHEN` pattern matching into honest, dataset-supported domains (`Financial & Online Transaction Fraud`, `Identity & Impersonation Fraud`, `Cyber Intrusion & System Attack`, `Cyber Harassment & Content Offences`, and `Other / Aggregate Cybercrime`).

---

## 4. Schema Compatibility Guard for Uploaded Datasets

`check_fraud_schema_compatibility(columns)` explicitly inspects uploaded CSV headers before permitting a transaction fraud scan:
- Requires an `amount` column for statistical outlier & structuring rules.
- Enables duplicate ID checking only when `transaction_id` exists.
- Enables `LAG` temporal velocity checking only when both `account_id` and `transaction_time` exist.
- Non-compatible CSVs (e.g. summary geography tables) are clearly flagged in Dataset Studio rather than forced through misleading transaction rules.

---

## 5. Human-in-the-Loop Investigation & False-Positive Workflow

Analysts inspect each flagged record in the **Investigation Drawer** (`/app/fraud`), examine raw transaction fields alongside Spark Window evidence (`global_z_score`, `city_z_score`, `id_count`, `minutes_since_prev`), and persist decisions via `PATCH /api/fraud/investigations/{record_id}` (`data/investigations.json`) across 5 states:
`OPEN`, `UNDER_REVIEW`, `ESCALATED`, `VERIFIED_SUSPICIOUS`, and `FALSE_POSITIVE`.
