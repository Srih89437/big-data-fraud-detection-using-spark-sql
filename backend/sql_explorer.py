"""
Read-only Spark SQL Query Explorer service with strict safety validation,
curated Big Data academic sample queries, execution duration timing,
and Spark DataFrame schema/partition telemetry.
"""

from __future__ import annotations

import re
from time import perf_counter
from typing import Any, Dict, List

from pyspark.sql import SparkSession

try:
    from backend.fraud_engine import ensure_all_spark_views
except ImportError:
    from fraud_engine import ensure_all_spark_views

FORBIDDEN_SQL_KEYWORDS = re.compile(
    r"\b(DROP|DELETE|INSERT|UPDATE|ALTER|CREATE|TRUNCATE|MERGE|REPLACE|GRANT|REVOKE|COPY|LOAD|ADD|SET|USE|REFRESH|CACHE|UNCACHE|CLEAR|CALL|EXEC)\b",
    re.IGNORECASE,
)

SAMPLE_QUERIES: List[Dict[str, str]] = [
    {
        "id": "state_ranking_2024",
        "title": "State-wise Cybercrime Ranking & Share (2024)",
        "category": "State-wise Analysis",
        "description": "Window function ranking across all 36 Indian States & UTs with national share percentage.",
        "sql": (
            "SELECT national_rank AS rank, state_ut, category, cases, prev_year_cases, yoy_pct, national_share_pct\n"
            "FROM state_crime_long\n"
            "WHERE year = 2024\n"
            "ORDER BY national_rank ASC\n"
            "LIMIT 20"
        ),
    },
    {
        "id": "yearly_trends",
        "title": "Year-wise National Trajectory (2020–2024)",
        "category": "Year-wise Trends",
        "description": "Aggregated annual totals across States vs Union Territories using Spark SQL GROUP BY.",
        "sql": (
            "SELECT year,\n"
            "       SUM(CASE WHEN category = 'State' THEN cases ELSE 0 END) AS state_cases,\n"
            "       SUM(CASE WHEN category = 'Union Territory' THEN cases ELSE 0 END) AS ut_cases,\n"
            "       SUM(cases) AS total_cases\n"
            "FROM state_crime_long\n"
            "GROUP BY year\n"
            "ORDER BY year ASC"
        ),
    },
    {
        "id": "crime_head_fraud",
        "title": "Financial & Online Fraud Crime Heads (Table 9A)",
        "category": "Crime Category Analysis",
        "description": "Filter official Crime in India Table 9A entries classified under Financial & Online Transaction Fraud.",
        "sql": (
            "SELECT year, crime_head, CAST(ROUND(SUM(cases), 0) AS BIGINT) AS registered_cases\n"
            "FROM india_crime_heads\n"
            "WHERE fraud_domain = 'Financial & Online Transaction Fraud' AND year >= 2020\n"
            "GROUP BY year, crime_head\n"
            "ORDER BY year DESC, registered_cases DESC\n"
            "LIMIT 25"
        ),
    },
    {
        "id": "suspicious_tx_top",
        "title": "Top Suspicious Transactions Flagged by Spark SQL",
        "category": "Suspicious Activity",
        "description": "Inspect high-risk anomalies identified via Z-score, duplicate ID, and LAG velocity rules.",
        "sql": (
            "SELECT transaction_id, account_id, city, amount, global_z_score, minutes_since_prev,\n"
            "       risk_score, severity, detection_category, detection_reason\n"
            "FROM suspicious_transactions\n"
            "WHERE risk_score > 0\n"
            "ORDER BY risk_score DESC, amount DESC\n"
            "LIMIT 25"
        ),
    },
    {
        "id": "state_infra_join",
        "title": "Join: Cybercrime Load vs Police Infrastructure",
        "category": "Cross-Dataset Join",
        "description": "Joins official 2024 state cases with state cyber police station capacity via Spark SQL LEFT JOIN.",
        "sql": (
            "SELECT s.state_ut, s.cases AS cases_2024, s.yoy_pct,\n"
            "       i.Cyber_Police_Stations, i.Specialist_Investigators,\n"
            "       ROUND(s.cases / CAST(i.Cyber_Police_Stations AS DOUBLE), 1) AS cases_per_station\n"
            "FROM state_crime_long s\n"
            "LEFT JOIN state_infrastructure i\n"
            "  ON LOWER(TRIM(s.state_ut)) = LOWER(TRIM(i.state_ut))\n"
            "WHERE s.year = 2024\n"
            "ORDER BY cases_per_station DESC\n"
            "LIMIT 15"
        ),
    },
    {
        "id": "payment_channel_fraud",
        "title": "Payment Channel Fraud & Recovery Aggregation",
        "category": "Aggregated Statistics",
        "description": "Aggregate flagged fraud attempts, defrauded amounts (Lakhs), and automated recovery rates.",
        "sql": (
            "SELECT Payment_Channel,\n"
            "       SUM(Flagged_Fraud_Attempts) AS total_flagged_attempts,\n"
            "       ROUND(SUM(Total_Defrauded_Amount_Lakhs), 2) AS total_defrauded_lakhs,\n"
            "       ROUND(AVG(Automated_Recovery_Rate_Pct), 1) AS avg_recovery_pct,\n"
            "       ROUND(AVG(Risk_Score), 2) AS avg_risk_score\n"
            "FROM financial_fraud_surveillance\n"
            "GROUP BY Payment_Channel\n"
            "ORDER BY total_defrauded_lakhs DESC"
        ),
    },
    {
        "id": "city_tx_outliers",
        "title": "City-wise Transaction Volume & Anomaly Summary",
        "category": "Comparative Analysis",
        "description": "Spark SQL grouping over partitioned transactions comparing normal vs suspicious amounts by city.",
        "sql": (
            "SELECT city,\n"
            "       COUNT(*) AS total_tx,\n"
            "       SUM(CASE WHEN risk_score > 0 THEN 1 ELSE 0 END) AS flagged_tx,\n"
            "       ROUND(AVG(amount), 2) AS avg_amount,\n"
            "       ROUND(MAX(amount), 2) AS max_amount\n"
            "FROM suspicious_transactions\n"
            "GROUP BY city\n"
            "ORDER BY flagged_tx DESC, total_tx DESC"
        ),
    },
]


def _strip_sql_comments(sql: str) -> str:
    no_line = re.sub(r"--[^\n]*", "", sql)
    no_block = re.sub(r"/\*[\s\S]*?\*/", "", no_line)
    return no_block.strip()


def validate_readonly_sql(query: str) -> str:
    cleaned = _strip_sql_comments(query)
    if not cleaned:
        raise ValueError("SQL query cannot be empty.")

    # Allow a single trailing semicolon, reject embedded semicolons
    cleaned = cleaned.rstrip(";").strip()
    if ";" in cleaned:
        raise ValueError("Only a single read-only SELECT or WITH statement is permitted.")

    if not re.match(r"^(SELECT|WITH)\b", cleaned, re.IGNORECASE):
        raise ValueError("Only read-only SELECT or WITH CTE queries are permitted.")

    # Ignore string literals when scanning for forbidden keywords
    without_strings = re.sub(r"'[^']*'", "''", cleaned)
    match = FORBIDDEN_SQL_KEYWORDS.search(without_strings)
    if match:
        raise ValueError(f"Operation '{match.group(1).upper()}' is blocked in the read-only SQL Explorer.")

    return cleaned


def execute_readonly_sql(spark: SparkSession, query: str, limit: int = 200) -> Dict[str, Any]:
    ensure_all_spark_views(spark)
    safe_sql = validate_readonly_sql(query)
    capped_limit = max(1, min(int(limit), 500))

    t0 = perf_counter()
    df = spark.sql(safe_sql)
    partitions = df.rdd.getNumPartitions()

    # Fetch up to capped_limit + 1 to detect truncation without forcing unbounded collect
    collected = df.limit(capped_limit + 1).collect()
    truncated = len(collected) > capped_limit
    rows_slice = collected[:capped_limit]
    duration_ms = round((perf_counter() - t0) * 1000, 1)

    schema = [{"name": field.name, "type": field.dataType.simpleString()} for field in df.schema.fields]
    rows = []
    for r in rows_slice:
        d = r.asDict(recursive=True)
        # Convert non-JSON-native types (date/datetime/Decimal) cleanly
        clean_row = {}
        for k, v in d.items():
            if hasattr(v, "isoformat"):
                clean_row[k] = v.isoformat()
            else:
                clean_row[k] = v
        rows.append(clean_row)

    return {
        "status": "success",
        "engine": f"Apache Spark SQL {spark.version}",
        "duration_ms": duration_ms,
        "partitions": partitions,
        "returned_rows": len(rows),
        "truncated": truncated,
        "limit": capped_limit,
        "schema": schema,
        "columns": [f["name"] for f in schema],
        "rows": rows,
    }


def get_sql_catalog(spark: SparkSession) -> Dict[str, Any]:
    ensure_all_spark_views(spark)
    tables = []
    for t in spark.catalog.listTables():
        if t.name.startswith("_"):
            continue
        try:
            df = spark.table(t.name)
            tables.append({
                "name": t.name,
                "columns": [{"name": f.name, "type": f.dataType.simpleString()} for f in df.schema.fields],
            })
        except Exception:
            continue

    return {
        "engine": f"Apache Spark SQL {spark.version}",
        "tables": tables,
        "samples": SAMPLE_QUERIES,
    }
