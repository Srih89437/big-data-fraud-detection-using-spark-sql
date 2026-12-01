// Shared API and domain types. Every value here originates from the Spark SQL backend.

/** One row of GET /api/matrix?year=YYYY */
export interface MatrixRow {
  code: string;
  state_ut: string;
  category: 'State' | 'Union Territory';
  cases: number;
  rank: number;
  share: number;
  yoy_change: number | null;
  cagr_5yr: number | null;
  total_cases_5yr: number;
  /** [c2020, c2021, c2022, c2023, c2024] */
  sparkline: number[];
  history: Record<string, number>;
}

/** Response of GET /api/matrix?year=YYYY */
export interface MatrixResponse {
  year: number;
  total_cases: number;
  jurisdiction_count: number;
  matrix: MatrixRow[];
  source: string;
}

export type JurisdictionCategory = 'State' | 'Union Territory';

/** One row of GET /api/states?year=YYYY */
export interface StateRow {
  state_ut: string;
  category: JurisdictionCategory;
  cases: number;
}

/** Response of GET /api/states?year=YYYY */
export interface StatesResponse {
  year: number;
  states: StateRow[];
  source: string;
}

/** Response of GET /api/overview?year=YYYY */
export interface OverviewResponse {
  year: number;
  state_cases: number;
  ut_cases: number;
  total_cases: number;
  jurisdictions: number;
}

/** Response of GET /api/state/{name} — years arrive as dynamic keys. */
export interface StateDetailResponse {
  state_ut: string;
  category: JurisdictionCategory;
  [year: string]: string | number;
}

export interface TrendPoint {
  year: number;
  cases: number;
}

/** Response of GET /api/trends */
export interface TrendsResponse {
  national_total: TrendPoint[];
  source: string;
}

/** Response of GET /api/years */
export interface YearsResponse {
  years: number[];
}

export interface BootstrapTopJurisdiction {
  rank: number;
  state_ut: string;
  code: string;
  category: JurisdictionCategory;
  cases: number;
  share: number;
  yoy_change: number;
}

/** Response of GET /api/bootstrap */
export interface BootstrapResponse {
  status: string;
  version: string;
  as_of: string;
  source: string;
  engine: string;
  years: number[];
  latest_year: number;
  latest_total: number;
  previous_total: number;
  yoy_change_pct: number;
  jurisdiction_count: number;
  national_totals: TrendPoint[];
  top_5: BootstrapTopJurisdiction[];
  top_5_cases?: number;
  top_5_share?: number;
  fastest_growth?: {
    state_ut: string;
    code: string;
    cases: number;
    yoy_change: number;
  };
}

// ---- Fraud Detection & Investigation Types ----
export type InvestigationStatus =
  | 'OPEN'
  | 'UNDER_REVIEW'
  | 'ESCALATED'
  | 'VERIFIED_SUSPICIOUS'
  | 'FALSE_POSITIVE';

export type FraudSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface FraudDetectionConfig {
  dataset_id?: string | null;
  z_threshold: number;
  city_z_threshold: number;
  velocity_window_minutes: number;
  enable_duplicate_check: boolean;
  enable_structuring_check: boolean;
  limit?: number;
}

export interface SuspiciousRecord {
  record_id: string;
  transaction_id: string;
  account_id: string;
  amount: number;
  transaction_time: string | null;
  city: string;
  id_count: number;
  global_avg: number;
  global_z_score: number;
  city_avg: number;
  city_z_score: number;
  account_tx_count: number;
  minutes_since_prev: number | null;
  risk_score: number;
  severity: FraudSeverity;
  detection_category: string;
  detection_reason: string;
  investigation_status: InvestigationStatus;
  analyst_notes: string;
  reviewer?: string;
  updated_at?: string | null;
  is_confirmed_fraud_label: boolean;
  classification_label_type: string;
  detected_at: string;
}

export interface FraudDetectionResponse {
  dataset: string;
  dataset_id: string;
  provenance_notice: string;
  engine: string;
  execution_duration_ms: number;
  rules_config: {
    z_threshold: number;
    city_z_threshold: number;
    velocity_window_minutes: number;
    enable_duplicate_check: boolean;
    enable_structuring_check: boolean;
  };
  summary: {
    total_records_processed: number;
    suspicious_records_identified: number;
    flag_rate_pct: number;
    partitions: number;
    investigation_counts: Record<string, number>;
    avg_amount: number | null;
    std_amount: number | null;
    max_amount: number | null;
    total_flagged_amount: number | null;
  };
  by_category: Array<{ category: string; count: number; total_amount: number }>;
  by_severity: Array<{ severity: FraudSeverity; count: number }>;
  by_city: Array<{
    city: string;
    total_transactions: number;
    suspicious_count: number;
    avg_amount: number;
    suspicious_amount: number;
  }>;
  records: SuspiciousRecord[];
}

// ---- Spark SQL Explorer Types ----
export interface SqlTableColumn {
  name: string;
  type: string;
}

export interface SqlSampleQuery {
  id: string;
  title: string;
  category: string;
  description: string;
  sql: string;
}

export interface SqlCatalogResponse {
  engine: string;
  tables: Array<{ name: string; columns: SqlTableColumn[] }>;
  samples: SqlSampleQuery[];
}

export interface SqlExecuteResponse {
  status: 'success';
  engine: string;
  duration_ms: number;
  partitions: number;
  returned_rows: number;
  truncated: boolean;
  limit: number;
  schema: SqlTableColumn[];
  columns: string[];
  rows: Array<Record<string, unknown>>;
}

// ---- Crime Head Analytics, Jurisdiction Intelligence & Big Data Telemetry ----
export interface CrimeHeadAnalyticsResponse {
  source: string;
  engine: string;
  execution_duration_ms: number;
  filter_year: number | null;
  available_years: number[];
  by_fraud_domain: Array<{ fraud_domain: string; entries: number; total_cases: number }>;
  top_crime_heads: Array<{ crime_head: string; fraud_domain: string; total_cases: number }>;
  top_motives: Array<{ cyber_motive: string; total_cases: number }>;
  domain_yearly: Array<{ year: number; fraud_domain: string; total_cases: number }>;
}

export interface JurisdictionIntelligenceRow {
  state_ut: string;
  category: JurisdictionCategory;
  year: number;
  cases: number;
  prev_year_cases: number | null;
  yoy_pct: number | null;
  national_rank: number;
  cyber_police_stations: number | null;
  specialist_investigators: number | null;
  cyber_digital_labs: number | null;
  annual_budget_cr: number | null;
  cases_per_station: number | null;
  cases_per_investigator: number | null;
  priority_tier: 'PRIORITY_1_CRITICAL' | 'PRIORITY_2_HIGH' | 'PRIORITY_3_ELEVATED' | 'BASELINE';
  priority_reason: string;
}

export interface JurisdictionIntelligenceResponse {
  year: number;
  engine: string;
  execution_duration_ms: number;
  join_operation: string;
  disclaimer: string;
  jurisdictions: JurisdictionIntelligenceRow[];
}

export interface BigDataTelemetryResponse {
  spark_version: string;
  app_name: string;
  master: string;
  default_parallelism: number;
  shuffle_partitions: string;
  driver_memory: string;
  total_probe_ms: number;
  registered_views: Array<{
    view: string;
    description: string;
    rows: number;
    columns: number;
    partitions: number;
    count_ms: number;
  }>;
}
