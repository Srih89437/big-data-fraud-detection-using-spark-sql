"""
Comprehensive End-to-End Integration Tests (Stdlib urllib, zero extra deps)
Against the live FastAPI + Apache Spark SQL backend at http://127.0.0.1:8000:
1. /api/health & /api/bigdata/telemetry (Spark version, partitions, views)
2. /api/fraud/detect (reproducibility, honest labels, rules config)
3. /api/fraud/investigations/{record_id} (PATCH review + FALSE_POSITIVE workflow)
4. /api/sql/catalog & /api/sql/execute (read-only queries, error/DDL blocking)
5. /api/analytics/crime-heads & /api/intelligence/jurisdictions (Table 9A + JOIN)
6. /api/custom-datasets/upload & /profile (Spark profiling, duplicates, compatibility)
"""

import json
import os
import urllib.error
import urllib.request
import uuid
from pathlib import Path

BASE_URL = os.environ.get("API_BASE_URL", "http://127.0.0.1:8000").rstrip("/")
ROOT = Path(__file__).resolve().parents[1]
INVESTIGATIONS_FILE = ROOT / "data" / "investigations.json"


def _req(path: str, method: str = "GET", payload=None, raw_body: bytes = None, headers: dict = None):
    url = f"{BASE_URL}{path}"
    hdrs = dict(headers or {})
    data = raw_body
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body_txt = exc.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(body_txt)
        except Exception:
            parsed = {"detail": body_txt}
        return exc.code, parsed


def _upload_csv(filename: str, csv_text: str):
    boundary = f"----FraudLensTest{uuid.uuid4().hex}"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        f"Content-Type: text/csv\r\n\r\n"
        f"{csv_text}\r\n"
        f"--{boundary}--\r\n"
    ).encode("utf-8")
    return _req(
        "/api/custom-datasets/upload",
        method="POST",
        raw_body=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )


def test_health_and_telemetry():
    code, body = _req("/api/health")
    assert code == 200, body
    assert body["spark_connected"] is True
    assert "Apache Spark SQL" in body["engine"]
    assert body["jurisdiction_count"] == 36

    tcode, tel = _req("/api/bigdata/telemetry")
    assert tcode == 200, tel
    assert len(tel["registered_views"]) >= 7
    assert tel["default_parallelism"] >= 1
    return tel


def test_fraud_detection_reproducible_and_honest():
    c1, d1 = _req("/api/fraud/detect", method="POST", payload={"z_threshold": 2.8, "limit": 200})
    c2, d2 = _req("/api/fraud/detect", method="POST", payload={"z_threshold": 2.8, "limit": 200})
    assert c1 == 200 and c2 == 200, (d1, d2)
    assert d1["summary"]["total_records_processed"] == 1001
    assert d1["summary"]["suspicious_records_identified"] > 0
    assert d1["summary"]["suspicious_records_identified"] == d2["summary"]["suspicious_records_identified"]
    assert d1["execution_duration_ms"] > 0
    assert "not confirmed fraud" in d1["provenance_notice"].lower()

    first = d1["records"][0]
    assert first["is_confirmed_fraud_label"] is False
    assert first["detection_reason"]
    assert first["detection_category"]
    assert first["severity"] in {"CRITICAL", "HIGH", "MEDIUM", "LOW"}
    return d1


def test_investigation_workflow_persistence():
    inv_backup = INVESTIGATIONS_FILE.read_text(encoding="utf-8") if INVESTIGATIONS_FILE.exists() else None
    try:
        _, res = _req("/api/fraud/detect?limit=10")
        rid = res["records"][0]["record_id"]

        pcode, patch_res = _req(
            f"/api/fraud/investigations/{urllib.parse.quote(rid, safe='')}",
            method="PATCH",
            payload={
                "status": "FALSE_POSITIVE",
                "notes": "Verified scheduled payroll batch in automated test",
                "reviewer": "QA Auditor",
            },
        )
        assert pcode == 200, patch_res
        assert patch_res["investigation"]["status"] == "FALSE_POSITIVE"

        _, res_after = _req("/api/fraud/detect?limit=10")
        updated = next(r for r in res_after["records"] if r["record_id"] == rid)
        assert updated["investigation_status"] == "FALSE_POSITIVE"
        assert "payroll" in updated["analyst_notes"]
    finally:
        if inv_backup is None:
            INVESTIGATIONS_FILE.unlink(missing_ok=True)
        else:
            INVESTIGATIONS_FILE.write_text(inv_backup, encoding="utf-8")


def test_sql_explorer_catalog_execution_and_guardrails():
    ccode, cbody = _req("/api/sql/catalog")
    assert ccode == 200, cbody
    view_names = {t["name"] for t in cbody["tables"]}
    assert "state_crime_long" in view_names
    assert "suspicious_transactions" in view_names
    assert len(cbody["samples"]) >= 6

    ocode, obody = _req(
        "/api/sql/execute",
        method="POST",
        payload={"query": "SELECT state_ut, cases FROM state_crime_long WHERE year = 2024 ORDER BY cases DESC LIMIT 5"},
    )
    assert ocode == 200, obody
    assert obody["returned_rows"] == 5
    assert obody["columns"] == ["state_ut", "cases"]

    bcode, _ = _req("/api/sql/execute", method="POST", payload={"query": "DROP TABLE state_crime_long"})
    assert bcode == 400


def test_crime_head_and_jurisdiction_join_analytics():
    ccode, chb = _req("/api/analytics/crime-heads")
    assert ccode == 200, chb
    assert len(chb["by_fraud_domain"]) > 0
    assert len(chb["top_crime_heads"]) > 0

    icode, ib = _req("/api/intelligence/jurisdictions?year=2024")
    assert icode == 200, ib
    assert len(ib["jurisdictions"]) == 36
    assert "LEFT JOIN" in ib["join_operation"]
    assert "not an official law-enforcement" in ib["disclaimer"].lower()
    return chb, ib


def test_dataset_studio_spark_upload_profile_and_compatibility():
    # 1. Non-compatible CSV (with duplicate row)
    non_compat_csv = "region,score\nNorth,10\nSouth,20\nNorth,10\n"
    c1, b1 = _upload_csv("test_regions.csv", non_compat_csv)
    assert c1 == 200, b1
    ds1_id = b1["dataset"]["id"]
    try:
        assert b1["profile"]["row_count"] == 3
        assert b1["profile"]["duplicate_row_count"] == 1
        assert "Apache Spark SQL" in b1["profile"]["engine"]
        assert b1["profile"]["fraud_compatibility"]["compatible"] is False
    finally:
        _req(f"/api/custom-datasets/{ds1_id}", method="DELETE")

    # 2. Compatible transaction CSV -> tested directly in Fraud Engine
    tx_csv = (
        "transaction_id,account_id,amount,transaction_time,city\n"
        "T1,A1,100,2026-01-01 10:00:00,Mumbai\n"
        "T2,A1,120,2026-01-01 10:02:00,Mumbai\n"
        "T3,A2,110,2026-01-01 11:00:00,Mumbai\n"
        "T4,A3,95,2026-01-01 12:00:00,Mumbai\n"
        "T5,A4,105,2026-01-01 13:00:00,Mumbai\n"
        "T6,A5,500000,2026-01-01 14:00:00,Mumbai\n"
    )
    c2, b2 = _upload_csv("test_tx_compat.csv", tx_csv)
    assert c2 == 200, b2
    ds2_id = b2["dataset"]["id"]
    try:
        assert b2["profile"]["fraud_compatibility"]["compatible"] is True
        sc, scan = _req("/api/fraud/detect", method="POST", payload={"dataset_id": ds2_id, "z_threshold": 2.0})
        assert sc == 200, scan
        assert scan["summary"]["suspicious_records_identified"] >= 1
    finally:
        _req(f"/api/custom-datasets/{ds2_id}", method="DELETE")


if __name__ == "__main__":
    import urllib.parse

    tel = test_health_and_telemetry()
    print(f"PASS: test_health_and_telemetry (Spark {tel['spark_version']}, {len(tel['registered_views'])} views)")
    fd = test_fraud_detection_reproducible_and_honest()
    print(
        f"PASS: test_fraud_detection_reproducible_and_honest "
        f"({fd['summary']['suspicious_records_identified']}/{fd['summary']['total_records_processed']} flagged in {fd['execution_duration_ms']} ms)"
    )
    test_investigation_workflow_persistence()
    print("PASS: test_investigation_workflow_persistence")
    test_sql_explorer_catalog_execution_and_guardrails()
    print("PASS: test_sql_explorer_catalog_execution_and_guardrails")
    ch, intel = test_crime_head_and_jurisdiction_join_analytics()
    print(f"PASS: test_crime_head_and_jurisdiction_join_analytics ({len(ch['by_fraud_domain'])} domains, {len(intel['jurisdictions'])} jurisdictions)")
    test_dataset_studio_spark_upload_profile_and_compatibility()
    print("PASS: test_dataset_studio_spark_upload_profile_and_compatibility")
    print("\nAll 6 Spark Fraud & SQL E2E tests passed.")
