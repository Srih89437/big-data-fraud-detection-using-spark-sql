"""
Apache Spark & Spark SQL Fraud Detection, Classification, Law Enforcement Intelligence,
and Investigation Workflow Engine.

All aggregations, outlier statistics, window functions, and multi-dataset joins
execute inside Apache Spark SQL — no simulated metrics or fabricated evidence.
"""

from __future__ import annotations

import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from time import perf_counter
from typing import Any, Dict, List, Optional

from pyspark.sql import DataFrame, SparkSession
from pyspark.sql import functions as F

try:
    from src.demo_data import ensure_demo_data
except ImportError:  # pragma: no cover
    ensure_demo_data = None

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
CUSTOM_DIR = DATA_DIR / "custom_datasets"
TRANSACTIONS_CSV = DATA_DIR / "demo" / "transactions.csv"
CRIME_RECORDS_CSV = DATA_DIR / "demo" / "crime_records.csv"
INDIA_CRIMES_CSV = DATA_DIR / "india_cyber_crimes.csv"
STATE_CRIMES_CSV = DATA_DIR / "statewise_cyber_crimes_2020_2024.csv"
STATE_INFRA_CSV = CUSTOM_DIR / "india_state_cyber_infrastructure.csv"
FIN_FRAUD_CSV = CUSTOM_DIR / "financial_fraud_surveillance.csv"
GLOBAL_THREAT_CSV = CUSTOM_DIR / "global_cyber_threat_telemetry.csv"
INVESTIGATIONS_FILE = DATA_DIR / "investigations.json"

_inv_lock = threading.Lock()
_views_lock = threading.Lock()
_views_registered = False

VALID_INVESTIGATION_STATUSES = {
    "OPEN",
    "UNDER_REVIEW",
    "ESCALATED",
    "VERIFIED_SUSPICIOUS",
    "FALSE_POSITIVE",
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _load_investigations() -> Dict[str, Dict[str, Any]]:
    if not INVESTIGATIONS_FILE.exists():
        return {}
    try:
        raw = json.loads(INVESTIGATIONS_FILE.read_text(encoding="utf-8"))
        return raw if isinstance(raw, dict) else {}
    except Exception:
        return {}


def _save_investigations(store: Dict[str, Dict[str, Any]]) -> None:
    INVESTIGATIONS_FILE.parent.mkdir(parents=True, exist_ok=True)
    INVESTIGATIONS_FILE.write_text(json.dumps(store, indent=2), encoding="utf-8")


def ensure_all_spark_views(spark: SparkSession, force: bool = False) -> Dict[str, Any]:
    """Register and cache all project datasets as Spark SQL temp views."""
    global _views_registered
    with _views_lock:
        if _views_registered and not force:
            return {"status": "ready"}

        t0 = perf_counter()
        if ensure_demo_data is not None:
            # Ensure demo CSVs exist if deleted
            cwd_check = Path("data/demo/transactions.csv")
            if not TRANSACTIONS_CSV.exists() or not cwd_check.exists():
                ensure_demo_data()

        # 1. Statewise cybercrimes (2020-2024) + unpivoted long table with Window LAG/RANK
        if STATE_CRIMES_CSV.exists():
            sc_df = (
                spark.read.option("header", True)
                .option("inferSchema", True)
                .option("mode", "FAILFAST")
                .csv(str(STATE_CRIMES_CSV))
                .cache()
            )
            sc_df.createOrReplaceTempView("state_cyber_crimes")

            long_df = spark.sql("""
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
                with_windows AS (
                    SELECT
                        state_ut,
                        category,
                        year,
                        cases,
                        LAG(cases) OVER (PARTITION BY state_ut ORDER BY year) AS prev_year_cases,
                        RANK() OVER (PARTITION BY year ORDER BY cases DESC, state_ut ASC) AS national_rank,
                        SUM(cases) OVER (PARTITION BY year) AS national_year_total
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
                        THEN ROUND(((cases - prev_year_cases) / CAST(prev_year_cases AS DOUBLE)) * 100.0, 1)
                        ELSE NULL
                    END AS yoy_pct,
                    national_rank,
                    ROUND((cases / CAST(national_year_total AS DOUBLE)) * 100.0, 2) AS national_share_pct
                FROM with_windows
            """).cache()
            long_df.createOrReplaceTempView("state_crime_long")

        # 2. National Crime Heads & Cyber Motives (data/india_cyber_crimes.csv)
        if INDIA_CRIMES_CSV.exists():
            ich_raw = (
                spark.read.option("header", True)
                .option("inferSchema", True)
                .option("mode", "PERMISSIVE")
                .csv(str(INDIA_CRIMES_CSV))
            )
            ich_clean = (
                ich_raw.withColumnRenamed("Crime Head", "crime_head")
                .withColumnRenamed("Cyber Motive", "cyber_motive")
                .withColumnRenamed("Law", "law_section")
                .withColumnRenamed("Victim Type", "victim_type")
                .withColumnRenamed("SLL Act", "sll_act")
                .withColumn("year", F.col("year").cast("int"))
                .withColumn("cases", F.col("value").cast("double"))
                .withColumn("crime_head", F.trim(F.coalesce(F.col("crime_head"), F.lit(""))))
                .withColumn("cyber_motive", F.trim(F.coalesce(F.col("cyber_motive"), F.lit(""))))
                .withColumn(
                    "fraud_domain",
                    F.when(
                        F.lower(F.col("crime_head")).rlike(
                            "banking|upi|wallet|credit card|debit card|atm|otp|vishing|investment|lottery|cheating|fraud|gaming"
                        ),
                        F.lit("Financial & Online Transaction Fraud"),
                    )
                    .when(
                        F.lower(F.col("crime_head")).rlike("identity|personation|fake profile|privacy|confidentiality"),
                        F.lit("Identity & Impersonation Fraud"),
                    )
                    .when(
                        F.lower(F.col("crime_head")).rlike("ransomware|data theft|tampering|unauthorised|computer related|interception"),
                        F.lit("Cyber Intrusion & System Attack"),
                    )
                    .when(
                        F.lower(F.col("crime_head")).rlike("blackmail|stalking|bullying|obscene|sexually|defamation|morphing|suicide|fake news|terrorism"),
                        F.lit("Cyber Harassment & Content Offences"),
                    )
                    .otherwise(F.lit("Other / Aggregate Cybercrime")),
                )
                .cache()
            )
            ich_clean.createOrReplaceTempView("india_crime_heads")

        # 3. Transactions dataset (cleaned & partitioned by city)
        if TRANSACTIONS_CSV.exists():
            tx_df = (
                spark.read.option("header", True)
                .option("inferSchema", True)
                .option("mode", "PERMISSIVE")
                .csv(str(TRANSACTIONS_CSV))
                .withColumn("amount", F.col("amount").cast("double"))
                .withColumn("transaction_ts", F.to_timestamp("transaction_time"))
                .dropna(subset=["amount"])
                .repartition(4, F.col("city"))
                .cache()
            )
            tx_df.createOrReplaceTempView("transactions_raw")

        # 4. Crime records dataset (deduplicated by case_id)
        if CRIME_RECORDS_CSV.exists():
            cr_df = (
                spark.read.option("header", True)
                .option("inferSchema", True)
                .option("mode", "PERMISSIVE")
                .csv(str(CRIME_RECORDS_CSV))
                .withColumn("report_date", F.to_date("report_date"))
                .fillna({"city": "Unknown", "crime_type": "Unspecified"})
                .dropDuplicates(["case_id"])
                .cache()
            )
            cr_df.createOrReplaceTempView("crime_records")

        # 5. Enterprise/Infrastructure custom datasets
        if STATE_INFRA_CSV.exists():
            infra_df = (
                spark.read.option("header", True)
                .option("inferSchema", True)
                .csv(str(STATE_INFRA_CSV))
                .cache()
            )
            infra_df.createOrReplaceTempView("state_infrastructure")

        if FIN_FRAUD_CSV.exists():
            ff_df = (
                spark.read.option("header", True)
                .option("inferSchema", True)
                .csv(str(FIN_FRAUD_CSV))
                .cache()
            )
            ff_df.createOrReplaceTempView("financial_fraud_surveillance")

        if GLOBAL_THREAT_CSV.exists():
            gt_df = (
                spark.read.option("header", True)
                .option("inferSchema", True)
                .csv(str(GLOBAL_THREAT_CSV))
                .cache()
            )
            gt_df.createOrReplaceTempView("global_cyber_threat_telemetry")

        # Seed default suspicious_transactions view
        _build_suspicious_transactions_df(spark).createOrReplaceTempView("suspicious_transactions")
        _views_registered = True

        return {
            "status": "ready",
            "duration_ms": round((perf_counter() - t0) * 1000, 1),
        }


def check_fraud_schema_compatibility(columns: List[str]) -> Dict[str, Any]:
    """Honest schema inspection: reports whether a CSV supports transaction fraud detection."""
    lower_map = {c.lower().strip(): c for c in columns}
    has_amount = any(k in lower_map for k in ("amount", "transaction_amount", "total_defrauded_amount_lakhs"))
    has_tx_schema = "amount" in lower_map
    has_id = "transaction_id" in lower_map
    has_account = "account_id" in lower_map
    has_time = any(k in lower_map for k in ("transaction_time", "timestamp", "date", "month"))
    has_city = any(k in lower_map for k in ("city", "region", "state_ut", "country"))

    supported_rules: List[str] = []
    missing_fields: List[str] = []

    if has_tx_schema:
        supported_rules.append("Global Amount Z-Score Outlier")
        supported_rules.append("High-Value Round Structuring")
    else:
        missing_fields.append("amount (numeric transaction amount)")

    if has_tx_schema and has_id:
        supported_rules.append("Duplicate Transaction ID Replay")
    elif has_tx_schema:
        missing_fields.append("transaction_id (optional for duplicate check)")

    if has_tx_schema and has_account and "transaction_time" in lower_map:
        supported_rules.append("Rapid Account Velocity Burst (LAG Window)")
    elif has_tx_schema:
        missing_fields.append("account_id + transaction_time (optional for velocity check)")

    if has_tx_schema and has_city:
        supported_rules.append("Jurisdiction/City Relative Z-Score")

    return {
        "compatible": has_tx_schema,
        "has_ground_truth_labels": "label" in lower_map or "is_fraud" in lower_map,
        "supported_rules": supported_rules,
        "missing_fields": missing_fields,
        "note": (
            "Dataset supports Spark SQL transaction anomaly detection."
            if has_tx_schema
            else "Schema does not contain a transaction-level 'amount' column. Use Dataset Studio 3D profiler/visualizer instead of transaction fraud detection."
        ),
    }


def _build_suspicious_transactions_df(
    spark: SparkSession,
    source_path: Optional[Path] = None,
    z_threshold: float = 2.8,
    city_z_threshold: float = 2.4,
    velocity_window_minutes: int = 20,
    enable_duplicate_check: bool = True,
    enable_structuring_check: bool = True,
) -> DataFrame:
    """
    Build Spark DataFrame of transaction records enriched with Spark SQL Window metrics,
    explainable detection reasons, fraud classification, and risk scoring.
    """
    if source_path is None:
        base_df = spark.table("transactions_raw")
    else:
        raw_df = (
            spark.read.option("header", True)
            .option("inferSchema", True)
            .option("mode", "PERMISSIVE")
            .csv(str(source_path))
        )
        compat = check_fraud_schema_compatibility(raw_df.columns)
        if not compat["compatible"]:
            raise ValueError(compat["note"])

        if "transaction_id" not in raw_df.columns:
            raw_df = raw_df.withColumn(
                "transaction_id",
                F.concat(F.lit("ROW-"), F.monotonically_increasing_id().cast("string")),
            )
        if "account_id" not in raw_df.columns:
            raw_df = raw_df.withColumn("account_id", F.lit("UNKNOWN_ACCOUNT"))
        if "city" not in raw_df.columns:
            raw_df = raw_df.withColumn("city", F.lit("Unspecified"))
        if "transaction_time" not in raw_df.columns:
            raw_df = raw_df.withColumn("transaction_time", F.lit(None).cast("string"))

        base_df = (
            raw_df.withColumn("amount", F.col("amount").cast("double"))
            .withColumn("transaction_ts", F.to_timestamp("transaction_time"))
            .dropna(subset=["amount"])
        )

    base_df.createOrReplaceTempView("_tx_eval_input")
    dup_expr = "id_count > 1" if enable_duplicate_check else "FALSE"
    struct_expr = (
        "(amount >= 50000 AND MOD(CAST(amount AS BIGINT), 1000) = 0)"
        if enable_structuring_check
        else "FALSE"
    )

    scored_df = spark.sql(f"""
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
            SELECT
                *,
                CASE
                    WHEN global_std > 0 THEN ROUND((amount - global_avg) / global_std, 2)
                    ELSE 0.0
                END AS global_z_score,
                CASE
                    WHEN city_std > 0 THEN ROUND((amount - city_avg) / city_std, 2)
                    ELSE 0.0
                END AS city_z_score,
                CASE
                    WHEN transaction_ts IS NOT NULL AND prev_tx_ts IS NOT NULL
                    THEN ROUND((UNIX_TIMESTAMP(transaction_ts) - UNIX_TIMESTAMP(prev_tx_ts)) / 60.0, 1)
                    ELSE NULL
                END AS minutes_since_prev
            FROM windowed
        ),
        flags AS (
            SELECT
                *,
                ({dup_expr}) AS flag_duplicate,
                (global_z_score >= {float(z_threshold)}) AS flag_global_outlier,
                (city_z_score >= {float(city_z_threshold)} AND global_z_score < {float(z_threshold)}) AS flag_city_outlier,
                (minutes_since_prev IS NOT NULL AND minutes_since_prev <= {int(velocity_window_minutes)} AND amount >= 5000) AS flag_velocity,
                ({struct_expr}) AS flag_structuring
            FROM metrics
        )
        SELECT
            transaction_id,
            account_id,
            ROUND(amount, 2) AS amount,
            transaction_time,
            city,
            id_count,
            ROUND(global_avg, 2) AS global_avg,
            ROUND(global_std, 2) AS global_std,
            global_z_score,
            ROUND(city_avg, 2) AS city_avg,
            city_z_score,
            account_tx_count,
            minutes_since_prev,
            ROUND(prev_tx_amount, 2) AS prev_tx_amount,
            flag_duplicate,
            flag_global_outlier,
            flag_city_outlier,
            flag_velocity,
            flag_structuring,
            (
                (CASE WHEN flag_duplicate THEN 50 ELSE 0 END) +
                (CASE WHEN flag_global_outlier THEN 40 ELSE 0 END) +
                (CASE WHEN flag_city_outlier THEN 25 ELSE 0 END) +
                (CASE WHEN flag_velocity THEN 30 ELSE 0 END) +
                (CASE WHEN flag_structuring THEN 20 ELSE 0 END)
            ) AS raw_risk_score,
            LEAST(
                100,
                (CASE WHEN flag_duplicate THEN 50 ELSE 0 END) +
                (CASE WHEN flag_global_outlier THEN 40 ELSE 0 END) +
                (CASE WHEN flag_city_outlier THEN 25 ELSE 0 END) +
                (CASE WHEN flag_velocity THEN 30 ELSE 0 END) +
                (CASE WHEN flag_structuring THEN 20 ELSE 0 END)
            ) AS risk_score,
            CASE
                WHEN flag_duplicate THEN 'Duplicate / Replay Transaction Pattern'
                WHEN flag_global_outlier AND flag_velocity THEN 'High-Value Rapid Velocity Fraud Pattern'
                WHEN flag_global_outlier THEN 'Online Transaction High-Value Anomaly'
                WHEN flag_velocity THEN 'High-Velocity Account Burst'
                WHEN flag_structuring THEN 'High-Value Structuring Pattern'
                WHEN flag_city_outlier THEN 'Regional Spend Outlier'
                ELSE 'Normal Baseline'
            END AS detection_category,
            CONCAT_WS(' + ',
                CASE WHEN flag_duplicate THEN CONCAT('Duplicate transaction_id (', id_count, ' occurrences)') END,
                CASE WHEN flag_global_outlier THEN CONCAT('Amount Z-score ', global_z_score, ' >= {float(z_threshold)} (global avg ', ROUND(global_avg, 0), ')') END,
                CASE WHEN flag_city_outlier THEN CONCAT('City Z-score ', city_z_score, ' >= {float(city_z_threshold)} in ', city) END,
                CASE WHEN flag_velocity THEN CONCAT('Rapid burst: ', minutes_since_prev, ' min after prior tx on ', account_id) END,
                CASE WHEN flag_structuring THEN 'Exact round-thousand amount >= 50,000' END
            ) AS detection_reason
        FROM flags
    """)

    return scored_df.withColumn(
        "severity",
        F.when(F.col("risk_score") >= 70, F.lit("CRITICAL"))
        .when(F.col("risk_score") >= 40, F.lit("HIGH"))
        .when(F.col("risk_score") >= 25, F.lit("MEDIUM"))
        .otherwise(F.lit("LOW")),
    )


def run_fraud_detection(
    spark: SparkSession,
    dataset_id: Optional[str] = None,
    z_threshold: float = 2.8,
    city_z_threshold: float = 2.4,
    velocity_window_minutes: int = 20,
    enable_duplicate_check: bool = True,
    enable_structuring_check: bool = True,
    limit: int = 200,
) -> Dict[str, Any]:
    """Execute Spark SQL fraud & suspicious-activity detection and merge investigation states."""
    t0 = perf_counter()
    ensure_all_spark_views(spark)

    source_path: Optional[Path] = None
    dataset_label = "data/demo/transactions.csv (Synthetic Demonstration Dataset)"
    if dataset_id and dataset_id != "transactions.csv":
        candidate = CUSTOM_DIR / dataset_id
        if not candidate.exists() or not candidate.is_file():
            raise FileNotFoundError(f"Dataset '{dataset_id}' not found.")
        source_path = candidate
        dataset_label = f"data/custom_datasets/{dataset_id}"

    scored_df = _build_suspicious_transactions_df(
        spark=spark,
        source_path=source_path,
        z_threshold=z_threshold,
        city_z_threshold=city_z_threshold,
        velocity_window_minutes=velocity_window_minutes,
        enable_duplicate_check=enable_duplicate_check,
        enable_structuring_check=enable_structuring_check,
    ).cache()

    if source_path is None:
        scored_df.createOrReplaceTempView("suspicious_transactions")

    total_records = scored_df.count()
    flagged_df = scored_df.filter(F.col("risk_score") > 0).orderBy(
        F.col("risk_score").desc(), F.col("amount").desc()
    )
    flagged_count = flagged_df.count()

    # Category & Severity aggregations via Spark SQL
    scored_df.createOrReplaceTempView("_scored_tmp")
    by_category = [
        r.asDict()
        for r in spark.sql("""
            SELECT detection_category AS category, COUNT(*) AS count, ROUND(SUM(amount), 2) AS total_amount
            FROM _scored_tmp
            WHERE risk_score > 0
            GROUP BY detection_category
            ORDER BY count DESC
        """).collect()
    ]
    by_severity = [
        r.asDict()
        for r in spark.sql("""
            SELECT severity, COUNT(*) AS count
            FROM _scored_tmp
            WHERE risk_score > 0
            GROUP BY severity
            ORDER BY count DESC
        """).collect()
    ]
    by_city = [
        r.asDict()
        for r in spark.sql("""
            SELECT
                city,
                COUNT(*) AS total_transactions,
                SUM(CASE WHEN risk_score > 0 THEN 1 ELSE 0 END) AS suspicious_count,
                ROUND(AVG(amount), 2) AS avg_amount,
                ROUND(SUM(CASE WHEN risk_score > 0 THEN amount ELSE 0 END), 2) AS suspicious_amount
            FROM _scored_tmp
            GROUP BY city
            ORDER BY suspicious_count DESC, total_transactions DESC
        """).collect()
    ]

    summary_stats = spark.sql("""
        SELECT
            ROUND(AVG(amount), 2) AS avg_amount,
            ROUND(STDDEV_POP(amount), 2) AS std_amount,
            ROUND(MAX(amount), 2) AS max_amount,
            ROUND(SUM(CASE WHEN risk_score > 0 THEN amount ELSE 0 END), 2) AS total_flagged_amount
        FROM _scored_tmp
    """).first().asDict()

    investigations = _load_investigations()
    detected_at = _now_iso()
    rows = []
    status_counts: Dict[str, int] = {s: 0 for s in VALID_INVESTIGATION_STATUSES}
    seen_ids: Dict[str, int] = {}
    for row in flagged_df.limit(limit).collect():
        d = row.asDict()
        tx_id = str(d["transaction_id"])
        seen_ids[tx_id] = seen_ids.get(tx_id, 0) + 1
        rid = tx_id if not d["flag_duplicate"] else f"{tx_id}_dup{seen_ids[tx_id]}"
        inv = investigations.get(rid) or investigations.get(tx_id) or {}
        inv_status = inv.get("status", "OPEN")
        status_counts[inv_status] = status_counts.get(inv_status, 0) + 1
        d["record_id"] = rid
        d["investigation_status"] = inv_status
        d["analyst_notes"] = inv.get("notes", "")
        d["reviewer"] = inv.get("reviewer", "")
        d["updated_at"] = inv.get("updated_at")
        d["is_confirmed_fraud_label"] = False
        d["classification_label_type"] = "Algorithmically Flagged (Requires Human Review)"
        d["detected_at"] = detected_at
        rows.append(d)

    duration_ms = round((perf_counter() - t0) * 1000, 1)
    scored_df.unpersist()

    return {
        "dataset": dataset_label,
        "dataset_id": dataset_id or "transactions.csv",
        "provenance_notice": (
            "Synthetic demonstration transaction dataset (no ground-truth fraud labels). "
            "Flagged rows represent algorithmic anomalies for investigation, not confirmed fraud."
        ),
        "engine": f"Apache Spark SQL {spark.version}",
        "execution_duration_ms": duration_ms,
        "rules_config": {
            "z_threshold": z_threshold,
            "city_z_threshold": city_z_threshold,
            "velocity_window_minutes": velocity_window_minutes,
            "enable_duplicate_check": enable_duplicate_check,
            "enable_structuring_check": enable_structuring_check,
        },
        "summary": {
            "total_records_processed": total_records,
            "suspicious_records_identified": flagged_count,
            "flag_rate_pct": round((flagged_count / total_records) * 100, 2) if total_records > 0 else 0.0,
            "partitions": flagged_df.rdd.getNumPartitions(),
            "investigation_counts": status_counts,
            **summary_stats,
        },
        "by_category": by_category,
        "by_severity": by_severity,
        "by_city": by_city,
        "records": rows,
    }


def update_investigation(
    record_id: str,
    status: str,
    notes: str = "",
    reviewer: str = "Fraud Analyst",
) -> Dict[str, Any]:
    """Persist analyst review workflow status (including false-positive marking)."""
    norm_status = status.strip().upper()
    if norm_status not in VALID_INVESTIGATION_STATUSES:
        raise ValueError(
            f"Invalid status '{status}'. Allowed: {', '.join(sorted(VALID_INVESTIGATION_STATUSES))}"
        )

    with _inv_lock:
        store = _load_investigations()
        entry = {
            "record_id": record_id,
            "status": norm_status,
            "notes": notes.strip()[:1000],
            "reviewer": reviewer.strip()[:80] or "Fraud Analyst",
            "updated_at": _now_iso(),
        }
        store[record_id] = entry
        _save_investigations(store)
        return entry


def list_investigations() -> Dict[str, Dict[str, Any]]:
    return _load_investigations()


def get_crime_head_analytics(spark: SparkSession, year: Optional[int] = None) -> Dict[str, Any]:
    """Run Spark SQL aggregations over official Crime in India Table 9A Crime Heads & Motives."""
    t0 = perf_counter()
    ensure_all_spark_views(spark)

    year_filter = f"AND year = {int(year)}" if year is not None else ""

    by_fraud_domain = [
        r.asDict()
        for r in spark.sql(f"""
            SELECT
                fraud_domain,
                COUNT(*) AS entries,
                CAST(ROUND(SUM(cases), 0) AS BIGINT) AS total_cases
            FROM india_crime_heads
            WHERE crime_head <> '' AND cases IS NOT NULL {year_filter}
            GROUP BY fraud_domain
            ORDER BY total_cases DESC
        """).collect()
    ]

    top_crime_heads = [
        r.asDict()
        for r in spark.sql(f"""
            SELECT
                crime_head,
                fraud_domain,
                CAST(ROUND(SUM(cases), 0) AS BIGINT) AS total_cases
            FROM india_crime_heads
            WHERE crime_head <> '' AND cases IS NOT NULL {year_filter}
            GROUP BY crime_head, fraud_domain
            ORDER BY total_cases DESC
            LIMIT 15
        """).collect()
    ]

    top_motives = [
        r.asDict()
        for r in spark.sql(f"""
            SELECT
                cyber_motive,
                CAST(ROUND(SUM(cases), 0) AS BIGINT) AS total_cases
            FROM india_crime_heads
            WHERE cyber_motive <> '' AND cases IS NOT NULL {year_filter}
            GROUP BY cyber_motive
            ORDER BY total_cases DESC
            LIMIT 12
        """).collect()
    ]

    domain_yearly = [
        r.asDict()
        for r in spark.sql("""
            SELECT
                year,
                fraud_domain,
                CAST(ROUND(SUM(cases), 0) AS BIGINT) AS total_cases
            FROM india_crime_heads
            WHERE crime_head <> '' AND cases IS NOT NULL AND year >= 2020
            GROUP BY year, fraud_domain
            ORDER BY year ASC, total_cases DESC
        """).collect()
    ]

    available_years = [
        r["year"]
        for r in spark.sql("""
            SELECT DISTINCT year FROM india_crime_heads
            WHERE year IS NOT NULL AND (crime_head <> '' OR cyber_motive <> '')
            ORDER BY year DESC
        """).collect()
    ]

    return {
        "source": "Crime in India / Table 9A: Cyber Crimes (data/india_cyber_crimes.csv)",
        "engine": f"Apache Spark SQL {spark.version}",
        "execution_duration_ms": round((perf_counter() - t0) * 1000, 1),
        "filter_year": year,
        "available_years": available_years,
        "by_fraud_domain": by_fraud_domain,
        "top_crime_heads": top_crime_heads,
        "top_motives": top_motives,
        "domain_yearly": domain_yearly,
    }


def get_jurisdiction_intelligence(spark: SparkSession, year: int = 2024) -> Dict[str, Any]:
    """
    Law-enforcement decision-support prioritization combining official statewise FIRs
    with state cyber infrastructure metrics via Spark SQL JOIN + Window Functions.
    """
    t0 = perf_counter()
    ensure_all_spark_views(spark)

    rows = [
        r.asDict()
        for r in spark.sql(f"""
            SELECT
                s.state_ut,
                s.category,
                s.year,
                s.cases,
                s.prev_year_cases,
                s.yoy_pct,
                s.national_rank,
                s.national_share_pct,
                i.Cyber_Police_Stations AS cyber_police_stations,
                i.Specialist_Investigators AS specialist_investigators,
                i.Cyber_Digital_Labs AS cyber_digital_labs,
                i.Annual_Cyber_Budget_Cr AS annual_budget_cr,
                CASE
                    WHEN i.Cyber_Police_Stations > 0
                    THEN ROUND(s.cases / CAST(i.Cyber_Police_Stations AS DOUBLE), 1)
                    ELSE NULL
                END AS cases_per_station,
                CASE
                    WHEN i.Specialist_Investigators > 0
                    THEN ROUND(s.cases / CAST(i.Specialist_Investigators AS DOUBLE), 1)
                    ELSE NULL
                END AS cases_per_investigator
            FROM state_crime_long s
            LEFT JOIN state_infrastructure i
                ON LOWER(TRIM(s.state_ut)) = LOWER(TRIM(i.state_ut))
            WHERE s.year = {int(year)}
            ORDER BY s.cases DESC
        """).collect()
    ]

    for r in rows:
        yoy = r.get("yoy_pct") or 0.0
        cases = r.get("cases") or 0
        if cases >= 10000 or (cases >= 2000 and yoy >= 50):
            r["priority_tier"] = "PRIORITY_1_CRITICAL"
            r["priority_reason"] = (
                "High absolute case concentration"
                if cases >= 10000
                else f"High volume with {yoy}% YoY surge"
            )
        elif cases >= 3000 or (cases >= 500 and yoy >= 40):
            r["priority_tier"] = "PRIORITY_2_HIGH"
            r["priority_reason"] = (
                "Elevated registration volume"
                if cases >= 3000
                else f"Rapid annual surge (+{yoy}%)"
            )
        elif cases >= 500:
            r["priority_tier"] = "PRIORITY_3_ELEVATED"
            r["priority_reason"] = "Moderate regional case load"
        else:
            r["priority_tier"] = "BASELINE"
            r["priority_reason"] = "Lower registered volume"

    return {
        "year": year,
        "engine": f"Apache Spark SQL {spark.version}",
        "execution_duration_ms": round((perf_counter() - t0) * 1000, 1),
        "join_operation": "state_crime_long LEFT JOIN state_infrastructure ON LOWER(TRIM(state_ut))",
        "disclaimer": (
            "Analytical decision-support prioritization only (not an official law-enforcement dispatch system). "
            "Case counts are official PIB/Crime in India figures; infrastructure capacity figures are seeded demonstration metrics."
        ),
        "jurisdictions": rows,
    }


def get_bigdata_telemetry(spark: SparkSession) -> Dict[str, Any]:
    """Measure live Spark session configuration, partition metadata, and data quality stats."""
    t0 = perf_counter()
    ensure_all_spark_views(spark)

    views_info = []
    view_names = [
        ("state_cyber_crimes", "Official Statewise FIR Totals (2020-2024)"),
        ("state_crime_long", "Unpivoted Windowed State Panel (LAG + RANK)"),
        ("india_crime_heads", "Official Table 9A Crime Heads & Motives"),
        ("transactions_raw", "Partitioned Transaction Log (Demo)"),
        ("suspicious_transactions", "Spark SQL Scored Transaction View"),
        ("crime_records", "Deduplicated Synthetic Crime Records"),
        ("state_infrastructure", "State Cyber Infrastructure (Seeded Demo)"),
        ("financial_fraud_surveillance", "Payment Channel Fraud Telemetry (Seeded Demo)"),
        ("global_cyber_threat_telemetry", "Global Cyber Threat Telemetry (Seeded Demo)"),
    ]

    for vname, desc in view_names:
        try:
            df = spark.table(vname)
            vt0 = perf_counter()
            row_cnt = df.count()
            v_ms = round((perf_counter() - vt0) * 1000, 1)
            views_info.append({
                "view": vname,
                "description": desc,
                "rows": row_cnt,
                "columns": len(df.columns),
                "partitions": df.rdd.getNumPartitions(),
                "count_ms": v_ms,
            })
        except Exception:
            pass

    sc = spark.sparkContext
    return {
        "spark_version": spark.version,
        "app_name": sc.appName,
        "master": sc.master,
        "default_parallelism": sc.defaultParallelism,
        "shuffle_partitions": spark.conf.get("spark.sql.shuffle.partitions", "4"),
        "driver_memory": spark.conf.get("spark.driver.memory", "2g"),
        "total_probe_ms": round((perf_counter() - t0) * 1000, 1),
        "registered_views": views_info,
    }
