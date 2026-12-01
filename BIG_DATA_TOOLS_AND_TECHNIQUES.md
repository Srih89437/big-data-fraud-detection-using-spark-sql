# Big Data Tools & Techniques Implemented

**Academic Subject:** Big Data Tools & Techniques  
**Engine Runtime:** Apache Spark `4.0.1` (PySpark + Spark SQL Catalyst Optimizer + JVM 17)  

---

## 1. Practical Application Matrix

Every Big Data concept below is executed inside PySpark / Spark SQL in the repository — never simulated in JavaScript or mocked with static figures.

| # | Big Data Concept | Where Implemented | Exact Code / Spark SQL Construct |
|---|---|---|---|
| 1 | **Distributed Processing Engine** | `backend/main.py` | `SparkSession.builder.appName(...).master("local[*]").config("spark.sql.shuffle.partitions", "4").config("spark.driver.memory", "2g")` |
| 2 | **Spark SQL Query Engine & Temp Views** | `backend/fraud_engine.py`, `backend/sql_explorer.py` | Registers 9 cached SQL temp views via `createOrReplaceTempView(...)` and executes queries via `spark.sql(...)` |
| 3 | **Schema Inference & Fail-Fast Ingestion** | `backend/main.py`, `backend/fraud_engine.py`, `backend/dataset_service.py` | `spark.read.option("header", True).option("inferSchema", True).option("mode", "FAILFAST" / "PERMISSIVE").csv(...)` plus `.json(...)` |
| 4 | **DataFrame Normalization & Unpivoting** | `backend/fraud_engine.py` | SQL `STACK(5, 2020, `2020`, ...)` converts wide 5-year state table (`36 rows`) into normalized `180-row` time-series panel `state_crime_long` |
| 5 | **Data Cleaning & Preprocessing** | `backend/fraud_engine.py` | `F.to_timestamp("transaction_time")`, `F.to_date("report_date")`, `.dropna(subset=["amount"])`, `.fillna({"city": "Unknown", "crime_type": "Unspecified"})`, `.dropDuplicates(["case_id"])` |
| 6 | **Data Quality Profiling & Duplicate Audit** | `backend/dataset_service.py` (`profile_dataset_spark`) | Single-pass `df.agg(F.sum(...), F.countDistinct(...))` for null counts and cardinality; `df.dropDuplicates().count()` to compute `duplicate_row_count` |
| 7 | **Partitioning & Repartitioning** | `backend/fraud_engine.py` | `tx_df.repartition(4, F.col("city"))` distributes transaction records across 4 hash partitions; `state_crime_long` repartitioned to 4 partitions; runtime inspects `df.rdd.getNumPartitions()` |
| 8 | **Aggregations, Grouping & Approximate Medians** | `backend/dataset_service.py`, `backend/fraud_engine.py` | `df.groupBy(...).agg(...)`, `F.percentile_approx(..., 0.5)`, `F.stddev_pop(...)`, `SUM(CASE WHEN ...)`, `COUNT(*)` |
| 9 | **Filtering, Sorting & Bounded Collection** | `backend/fraud_engine.py`, `backend/sql_explorer.py` | Pushdown `WHERE`, `.filter(...)`, `.orderBy(F.col("risk_score").desc())`, `df.limit(capped_limit + 1).collect()` to prevent driver OOM on large results |
| 10 | **Cross-Dataset Relational Joins** | `backend/fraud_engine.py` (`get_jurisdiction_intelligence`) | Spark SQL `LEFT JOIN` between official `state_crime_long` (`s`) and `state_infrastructure` (`i`) on `LOWER(TRIM(s.state_ut)) = LOWER(TRIM(i.state_ut))` |
| 11 | **Analytic Window Functions** | `backend/fraud_engine.py` | `COUNT(*) OVER (PARTITION BY transaction_id)`, `AVG(amount) OVER ()`, `STDDEV_POP(amount) OVER ()`, `AVG/STDDEV_POP OVER (PARTITION BY city)`, `LAG(transaction_ts) OVER (PARTITION BY account_id ORDER BY transaction_ts)`, `RANK() OVER (PARTITION BY year ORDER BY cases DESC)` |
| 12 | **In-Memory Caching & Performance Telemetry** | `backend/fraud_engine.py`, `backend/sql_explorer.py`, `backend/dataset_service.py` | `.cache()` + `.unpersist()`, `perf_counter()` timings surfaced in APIs as `execution_duration_ms`, `processing_ms`, `count_ms`, and `duration_ms` |

---

## 2. Why Spark SQL Over Pure Pandas / Pure Python

1. **Catalyst Query Optimizer & Tungsten Execution:** Queries written against `state_crime_long`, `india_crime_heads`, and `suspicious_transactions` undergo Catalyst logical/physical planning rather than manual Python `for` loops.
2. **Multi-Rule Single-Pass Windowing:** In `_build_suspicious_transactions_df()`, global Z-score, city Z-score, duplicate ID multiplicity, and per-account sequential `LAG` gaps are all expressed cleanly inside CTEs (`windowed` -> `metrics` -> `flags`) in one Spark SQL DAG.
3. **Unified Multi-Dataset Catalog:** Joining official state FIR volumes (`state_cyber_crimes`) with infrastructure capacity (`state_infrastructure`) or querying Table 9A (`india_crime_heads`) runs seamlessly in the same SQL namespace without writing custom join loops.
4. **Honest Scaling Semantics:** Running with `master("local[*]")` lets the exact same PySpark DataFrames and Spark SQL queries scale out to YARN, Kubernetes, or Spark Standalone clusters simply by changing cluster submit configuration.

---

## 3. Measured Spark Runtime Telemetry

Verified directly against `/api/bigdata/telemetry` during automated E2E validation:
- **Spark Version:** `4.0.1`
- **Shuffle Partitions:** `4` (`spark.sql.shuffle.partitions`)
- **Driver Memory:** `2g`
- **Registered Temp Views:** `9` cached tables spanning `36` to `1,440` rows per view (`1` to `4` partitions each)
- **End-to-End Fraud Scan Latency (`transactions.csv`, `1,001` rows):** `2,124.9 ms` on initial cold/windowed evaluation including `by_category`, `by_severity`, `by_city`, and summary aggregations.
