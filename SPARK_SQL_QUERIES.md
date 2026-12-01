# Spark SQL Queries Reference

This document records the actual Apache Spark SQL queries executed across the platform (`backend/main.py`, `backend/fraud_engine.py`, and `backend/sql_explorer.py`).

---

## 1. Fraud Detection Multi-Rule Window Query (`backend/fraud_engine.py`)

Used inside `_build_suspicious_transactions_df()` to compute global and city-relative statistical Z-scores, duplicate ID replay counts, per-account temporal velocity gaps via `LAG()`, and round-value structuring indicators:

```sql
WITH windowed AS (
    SELECT
        transaction_id,
        account_id,
        CAST(amount AS DOUBLE) AS amount,
        CAST(transaction_time AS STRING) AS transaction_time,
        transaction_ts,
        COALESCE(city, 'Unspecified') AS city,
        COUNT(*) OVER (PARTITION BY transaction_id) AS id_count,
        AVG(amount) OVER () AS global_avg,
        STDDEV_POP(amount) OVER () AS global_std,
        AVG(amount) OVER (PARTITION BY city) AS city_avg,
        STDDEV_POP(amount) OVER (PARTITION BY city) AS city_std,
        COUNT(*) OVER (PARTITION BY account_id) AS account_tx_count,
        LAG(transaction_ts) OVER (PARTITION BY account_id ORDER BY transaction_ts) AS prev_tx_ts,
        LAG(amount) OVER (PARTITION BY account_id ORDER BY transaction_ts) AS prev_tx_amount
    FROM _tx_eval_input
),
metrics AS (
    SELECT *,
        ROUND(CASE WHEN global_std > 0 THEN (amount - global_avg) / global_std ELSE 0.0 END, 2) AS global_z_score,
        ROUND(CASE WHEN city_std > 0 THEN (amount - city_avg) / city_std ELSE 0.0 END, 2) AS city_z_score,
        ROUND((UNIX_TIMESTAMP(transaction_ts) - UNIX_TIMESTAMP(prev_tx_ts)) / 60.0, 2) AS minutes_since_prev
    FROM windowed
)
...
```

Summary breakdowns executed via Spark SQL over `_scored_tmp`:
- Category aggregation: `SELECT detection_category AS category, COUNT(*) AS count, ROUND(SUM(amount), 2) AS total_amount FROM _scored_tmp WHERE risk_score > 0 GROUP BY detection_category ORDER BY count DESC`
- Severity distribution: `SELECT severity, COUNT(*) AS count FROM _scored_tmp WHERE risk_score > 0 GROUP BY severity ORDER BY count DESC`
- City hotspot summary: `SELECT city, COUNT(*) AS total_transactions, SUM(CASE WHEN risk_score > 0 THEN 1 ELSE 0 END) AS suspicious_count, ROUND(AVG(amount), 2) AS avg_amount, ROUND(SUM(CASE WHEN risk_score > 0 THEN amount ELSE 0 END), 2) AS suspicious_amount FROM _scored_tmp GROUP BY city ORDER BY suspicious_count DESC, total_transactions DESC`

---

## 2. Wide-to-Long State Time-Series Normalization + Window `RANK` & `LAG` (`state_crime_long`)

Created in `ensure_all_spark_views()` using Spark SQL `STACK`:

```sql
WITH unpivoted AS (
    SELECT
        state_ut,
        category,
        STACK(5,
            2020, CAST(`2020` AS BIGINT),
            2021, CAST(`2021` AS BIGINT),
            2022, CAST(`2022` AS BIGINT),
            2023, CAST(`2023` AS BIGINT),
            2024, CAST(`2024` AS BIGINT)
        ) AS (year, cases)
    FROM state_cyber_crimes
),
with_window AS (
    SELECT
        state_ut,
        category,
        year,
        cases,
        LAG(cases) OVER (PARTITION BY state_ut ORDER BY year) AS prev_year_cases,
        SUM(cases) OVER (PARTITION BY year) AS national_year_total,
        RANK() OVER (PARTITION BY year ORDER BY cases DESC) AS national_rank
    FROM unpivoted
)
SELECT
    state_ut,
    category,
    year,
    cases,
    prev_year_cases,
    CASE
        WHEN prev_year_cases IS NOT NULL AND prev_year_cases > 0
        THEN ROUND(((cases - prev_year_cases) / CAST(prev_year_cases AS DOUBLE)) * 100.0, 2)
        ELSE NULL
    END AS yoy_pct,
    ROUND((cases / CAST(national_year_total AS DOUBLE)) * 100.0, 2) AS national_share_pct,
    national_rank
FROM with_window
```

---

## 3. Law Enforcement Cross-Dataset `LEFT JOIN` (`get_jurisdiction_intelligence`)

Joins official state cybercrime caseloads (`state_crime_long`) with state infrastructure (`state_infrastructure`) to calculate per-station and per-investigator demand indicators:

```sql
SELECT
    s.state_ut,
    s.category,
    s.year,
    s.cases,
    s.prev_year_cases,
    s.yoy_pct,
    s.national_rank,
    i.Cyber_Police_Stations AS cyber_police_stations,
    i.Specialist_Investigators AS specialist_investigators,
    i.Cyber_Digital_Labs AS cyber_digital_labs,
    i.Annual_Cyber_Budget_Cr AS annual_budget_cr,
    CASE WHEN i.Cyber_Police_Stations > 0
         THEN ROUND(s.cases / CAST(i.Cyber_Police_Stations AS DOUBLE), 1)
         ELSE NULL END AS cases_per_station,
    CASE WHEN i.Specialist_Investigators > 0
         THEN ROUND(s.cases / CAST(i.Specialist_Investigators AS DOUBLE), 1)
         ELSE NULL END AS cases_per_investigator
FROM state_crime_long s
LEFT JOIN state_infrastructure i
    ON LOWER(TRIM(s.state_ut)) = LOWER(TRIM(i.state_ut))
WHERE s.year = 2024
ORDER BY s.cases DESC
```

---

## 4. Official Table 9A Fraud Domain & Crime Head Aggregation (`get_crime_head_analytics`)

```sql
SELECT
    fraud_domain,
    COUNT(*) AS entries,
    CAST(ROUND(SUM(cases), 0) AS BIGINT) AS total_cases
FROM india_crime_heads
WHERE crime_head <> '' AND cases IS NOT NULL
GROUP BY fraud_domain
ORDER BY total_cases DESC
```

---

## 5. Curated Interactive Queries in Spark SQL Explorer (`/app/sql`)

`backend/sql_explorer.py` exposes 7 ready-to-run queries:
1. **State-wise Cybercrime Ranking & Share (2024)** — queries `state_crime_long` sorted by `national_rank`.
2. **Year-wise National Trajectory (2020–2024)** — aggregates State vs UT splits using conditional `SUM(CASE WHEN ...)`.
3. **Financial & Online Fraud Crime Heads (Table 9A)** — filters `india_crime_heads` by `fraud_domain = 'Financial & Online Transaction Fraud'`.
4. **Top Suspicious Transactions Flagged by Spark SQL** — inspects `suspicious_transactions` ordered by `risk_score DESC, amount DESC`.
5. **Join: Cybercrime Load vs Police Infrastructure** — executes live `state_crime_long LEFT JOIN state_infrastructure`.
6. **Payment Channel Fraud Surveillance Ranking** — aggregates `financial_fraud_surveillance` by `Payment_Channel`.
7. **Transaction Risk Concentration by City Hub** — compares transaction totals, flagged counts, and max amounts across cities in `suspicious_transactions`.
