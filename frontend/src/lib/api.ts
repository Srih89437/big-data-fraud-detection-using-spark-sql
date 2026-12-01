// Typed client for the Apache Spark SQL backend. All dashboard figures originate from these endpoints.

import type {
  BigDataTelemetryResponse,
  BootstrapResponse,
  CrimeHeadAnalyticsResponse,
  FraudDetectionConfig,
  FraudDetectionResponse,
  InvestigationStatus,
  JurisdictionIntelligenceResponse,
  MatrixResponse,
  OverviewResponse,
  SqlCatalogResponse,
  SqlExecuteResponse,
  StateDetailResponse,
  StatesResponse,
  TrendsResponse,
  YearsResponse,
} from './types';

function resolveApiBase(): string {
  const env = (import.meta as { env?: Record<string, string> }).env;
  if (env?.VITE_API_BASE) return env.VITE_API_BASE.replace(/\/+$/, '');
  if (typeof window !== 'undefined' && window.location.hostname) {
    return `${window.location.protocol}//${window.location.hostname}:8000`;
  }
  return 'http://127.0.0.1:8000';
}

export const API_BASE: string = resolveApiBase();

/** In-flight + resolved cache so revisiting a section avoids duplicate queries. */
const cache = new Map<string, Promise<unknown>>();

async function fetchWithTimeout(url: string, timeoutMs = 20000): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function getJSON<T>(path: string): Promise<T> {
  const url = `${API_BASE}${path}`;
  const cached = cache.get(url);
  if (cached) return cached as Promise<T>;
  const p = fetchWithTimeout(url).then(async (r) => {
    if (!r.ok) {
      let detail = `HTTP ${r.status}`;
      try {
        const body = (await r.json()) as { detail?: string };
        if (body.detail) detail = body.detail;
      } catch {
        /* non-JSON error body */
      }
      throw new Error(detail);
    }
    return (await r.json()) as T;
  });
  cache.set(url, p);
  p.catch(() => cache.delete(url));
  return p;
}

export const fetchBootstrap = () => getJSON<BootstrapResponse>('/api/bootstrap');
export const fetchYears = () => getJSON<YearsResponse>('/api/years');
export const fetchStates = (year: number) =>
  getJSON<StatesResponse>(`/api/states?year=${year}`);
export const fetchOverview = (year: number) =>
  getJSON<OverviewResponse>(`/api/overview?year=${year}`);
export const fetchTrends = () => getJSON<TrendsResponse>('/api/trends');
export const fetchStateDetail = (name: string) =>
  getJSON<StateDetailResponse>(`/api/state/${encodeURIComponent(name)}`);
export const fetchMatrix = (year: number) =>
  getJSON<MatrixResponse>(`/api/matrix?year=${year}`);

export async function checkApiHealth(): Promise<{ online: boolean; engine: string }> {
  try {
    const res = await fetchWithTimeout(`${API_BASE}/api/health`, 5000);
    if (!res.ok) return { online: false, engine: 'Apache Spark SQL' };
    const data = (await res.json()) as { spark_connected?: boolean; engine?: string };
    return {
      online: Boolean(data.spark_connected),
      engine: data.engine || 'Apache Spark SQL',
    };
  } catch {
    return { online: false, engine: 'Apache Spark SQL' };
  }
}

async function requestJSON<T>(
  path: string,
  method: 'POST' | 'PATCH' | 'GET' = 'POST',
  body?: unknown,
  timeoutMs = 30000
): Promise<T> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      signal: controller.signal,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errBody = (await res.json()) as { detail?: string };
        if (errBody.detail) detail = errBody.detail;
      } catch {
        /* ignore parse error */
      }
      throw new Error(detail);
    }
    return (await res.json()) as T;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export const runFraudDetection = (config: Partial<FraudDetectionConfig> = {}) =>
  requestJSON<FraudDetectionResponse>('/api/fraud/detect', 'POST', config);

export const updateFraudInvestigation = (
  recordId: string,
  payload: { status: InvestigationStatus; notes: string; reviewer?: string }
) =>
  requestJSON<{ status: string; investigation: Record<string, unknown> }>(
    `/api/fraud/investigations/${encodeURIComponent(recordId)}`,
    'PATCH',
    payload
  );

export const fetchSqlCatalog = () => getJSON<SqlCatalogResponse>('/api/sql/catalog');

export const executeSparkSql = (query: string, limit = 200) =>
  requestJSON<SqlExecuteResponse>('/api/sql/execute', 'POST', { query, limit });

export const fetchCrimeHeadAnalytics = (year?: number) =>
  getJSON<CrimeHeadAnalyticsResponse>(
    year !== undefined ? `/api/analytics/crime-heads?year=${year}` : '/api/analytics/crime-heads'
  );

export const fetchJurisdictionIntelligence = (year: number) =>
  getJSON<JurisdictionIntelligenceResponse>(`/api/intelligence/jurisdictions?year=${year}`);

export const fetchBigDataTelemetry = () =>
  requestJSON<BigDataTelemetryResponse>('/api/bigdata/telemetry', 'GET');

export function prefetchAppData(year = 2024): void {
  void fetchOverview(year);
  void fetchStates(year);
  void fetchTrends();
  void fetchMatrix(year);
}

export function clearApiCache(): void {
  cache.clear();
}
