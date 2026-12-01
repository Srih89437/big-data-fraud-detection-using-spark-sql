// Dedicated Interactive 3D Analytics Suite (Phase 5)
// Single React Three Fiber WebGL pipeline + Recharts 2D companions backed 100% by Spark SQL APIs:
// A. 3D State-Wise Crime Landscape | B. 3D Historical Crime Trends (State x Year)
// C. 3D Official Crime Category Matrix (Table 9A) | D. 3D Jurisdiction Comparison
// E. 3D Fraud Detection Anomaly Scatter & Category Analytics

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { VisibleCanvas } from '../VisibleCanvas';
import { Grid, Html, Line, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line as ReLine,
  LineChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  Box,
  Cpu,
  GitCompare,
  Layers,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {
  fetchCrimeHeadAnalytics,
  runFraudDetection,
} from '../lib/api';
import type {
  CrimeHeadAnalyticsResponse,
  FraudDetectionResponse,
  FraudSeverity,
  MatrixRow,
  SuspiciousRecord,
} from '../lib/types';
import { Skeleton } from './ui';
import { StripeChartTooltip } from './MotionPrimitives';

export interface Analytics3DProps {
  year: number;
  years: number[];
  matrixRows: MatrixRow[];
  loading: boolean;
  onYearChange: (y: number) => void;
  onSelectState: (name: string) => void;
}

type AnalyticsTab = 'states' | 'trends' | 'categories' | 'compare' | 'fraud';

const fmt = (n: number | null | undefined) =>
  n !== null && n !== undefined ? Number(n).toLocaleString('en-IN') : '—';

const TAB_ITEMS: Array<{
  id: AnalyticsTab;
  label: string;
  subtitle: string;
  icon: typeof BarChart3;
}> = [
  {
    id: 'states',
    label: 'State-Wise 3D',
    subtitle: '36-jurisdiction 3D bar landscape',
    icon: BarChart3,
  },
  {
    id: 'trends',
    label: 'Historical Trends 3D',
    subtitle: 'Jurisdiction × Year (2020–2024)',
    icon: TrendingUp,
  },
  {
    id: 'categories',
    label: 'Crime Categories 3D',
    subtitle: 'Table 9A Fraud Domains × Year',
    icon: Layers,
  },
  {
    id: 'compare',
    label: 'Compare Jurisdictions',
    subtitle: 'Multi-state 5-year 3D lanes',
    icon: GitCompare,
  },
  {
    id: 'fraud',
    label: 'Fraud Detection 3D',
    subtitle: 'Flagged anomaly space & risk tiers',
    icon: ShieldAlert,
  },
];

const SEVERITY_COLOR: Record<FraudSeverity, string> = {
  CRITICAL: '#DC2626',
  HIGH: '#D97706',
  MEDIUM: '#0284C7',
  LOW: '#0D9488',
};

function colorForRatio(t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped < 0.3) return '#0284C7';
  if (clamped < 0.6) return '#0D9488';
  if (clamped < 0.85) return '#D97706';
  return '#DC2626';
}

interface BarNode {
  id: string;
  x: number;
  z: number;
  height: number;
  width: number;
  color: string;
  title: string;
  subtitle: string;
  valueLabel: string;
  selectableState?: string;
}

function Grid3DBarsScene({
  bars,
  gridExtent = 12,
  xLabels = [],
  zLabels = [],
  maxScaleLabel,
  midScaleLabel,
  selectedId,
  onSelectBar,
  resetSignal,
  defaultCam = [7.5, 6.2, 8.5],
}: {
  bars: BarNode[];
  gridExtent?: number;
  xLabels?: Array<{ text: string; x: number; z: number }>;
  zLabels?: Array<{ text: string; x: number; z: number }>;
  maxScaleLabel?: string;
  midScaleLabel?: string;
  selectedId?: string | null;
  onSelectBar?: (b: BarNode) => void;
  resetSignal: number;
  defaultCam?: [number, number, number];
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const controlsRef = useRef<OrbitControlsImpl>(null);

  useEffect(() => {
    if (!controlsRef.current) return;
    controlsRef.current.object.position.set(...defaultCam);
    controlsRef.current.target.set(0, 1.0, 0);
    controlsRef.current.update();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  const hoveredBar = hoveredId ? bars.find((b) => b.id === hoveredId) ?? null : null;
  const axisX = -(gridExtent / 2) + 0.6;
  const axisZ = -(gridExtent / 2) + 0.6;

  return (
    <>
      <ambientLight intensity={0.62} />
      <hemisphereLight args={['#E0F2FE', '#0F172A', 0.45]} />
      <directionalLight position={[9, 14, 9]} intensity={1.35} castShadow />
      <directionalLight position={[-8, 6, -8]} intensity={0.35} color="#CBD5E1" />

      <Grid
        args={[gridExtent, gridExtent]}
        sectionSize={2}
        cellSize={1}
        cellColor="#1E293B"
        sectionColor="#334155"
        fadeDistance={30}
        fadeStrength={1}
        position={[0, -0.005, 0]}
      />

      {/* Vertical Y-Axis Scale Pole & Reference Ticks */}
      {maxScaleLabel && (
        <group>
          <Line
            points={[
              [axisX, 0, axisZ],
              [axisX, 3.85, axisZ],
            ]}
            color="#475569"
            lineWidth={1.2}
          />
          <Html position={[axisX - 0.15, 0.05, axisZ]} center style={{ pointerEvents: 'none' }}>
            <span className="scene-axis-tick">0</span>
          </Html>
          {midScaleLabel && (
            <Html position={[axisX - 0.25, 1.9, axisZ]} center style={{ pointerEvents: 'none' }}>
              <span className="scene-axis-tick">{midScaleLabel}</span>
            </Html>
          )}
          <Html position={[axisX - 0.25, 3.85, axisZ]} center style={{ pointerEvents: 'none' }}>
            <span className="scene-axis-tick scene-axis-tick--accent">{maxScaleLabel}</span>
          </Html>
        </group>
      )}

      {bars.map((b) => {
        const isHov = hoveredId === b.id;
        const isSel = selectedId === b.id || (b.selectableState && selectedId === b.selectableState);
        return (
          <group key={b.id} position={[b.x, 0, b.z]}>
            <mesh
              position={[0, b.height / 2, 0]}
              castShadow
              receiveShadow
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
                setHoveredId(b.id);
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                document.body.style.cursor = '';
                setHoveredId(null);
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (e.delta > 5) return;
                onSelectBar?.(b);
              }}
            >
              <boxGeometry args={[b.width, Math.max(0.06, b.height), b.width]} />
              <meshStandardMaterial
                color={isSel ? '#38BDF8' : isHov ? '#E2E8F0' : b.color}
                roughness={0.44}
                metalness={0.14}
              />
            </mesh>
          </group>
        );
      })}

      {xLabels.map((lbl, idx) => (
        <Html key={`xl-${idx}`} position={[lbl.x, 0.02, lbl.z]} center style={{ pointerEvents: 'none' }}>
          <span className="scene-axis-tick">{lbl.text}</span>
        </Html>
      ))}

      {zLabels.map((lbl, idx) => (
        <Html key={`zl-${idx}`} position={[lbl.x, 0.02, lbl.z]} center style={{ pointerEvents: 'none' }}>
          <span className="scene-axis-tick scene-axis-tick--accent">{lbl.text}</span>
        </Html>
      ))}

      {hoveredBar && (
        <Html
          position={[hoveredBar.x, hoveredBar.height + 0.35, hoveredBar.z]}
          center
          zIndexRange={[50, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className="scene-tooltip-card">
            <strong>{hoveredBar.title}</strong>
            <span>{hoveredBar.subtitle}</span>
            <div className="scene-tooltip-val">{hoveredBar.valueLabel}</div>
          </div>
        </Html>
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={3}
        maxDistance={26}
        maxPolarAngle={Math.PI / 2 - 0.04}
      />
    </>
  );
}

function FraudScatterScene({
  records,
  selectedRecordId,
  onSelectRecord,
  resetSignal,
}: {
  records: SuspiciousRecord[];
  selectedRecordId: string | null;
  onSelectRecord: (rec: SuspiciousRecord) => void;
  resetSignal: number;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const controlsRef = useRef<OrbitControlsImpl>(null);

  useEffect(() => {
    if (!controlsRef.current) return;
    controlsRef.current.object.position.set(7.5, 6.0, 8.2);
    controlsRef.current.target.set(0, 2.0, 0);
    controlsRef.current.update();
  }, [resetSignal]);

  const boxSize = 6;
  const half = boxSize / 2;

  const points = useMemo(() => {
    if (!records.length) return [];
    const maxAmount = Math.max(...records.map((r) => r.amount), 1);
    const maxTxCount = Math.max(...records.map((r) => r.account_tx_count || 1), 1);
    return records.slice(0, 120).map((r, idx) => {
      // Tiny deterministic spread prevents duplicate/same-velocity spheres from occluding each other
      const jx = ((idx % 5) - 2) * 0.06;
      const jz = (((idx * 3) % 5) - 2) * 0.06;
      const px = Math.max(-half, Math.min(half, (r.amount / maxAmount) * boxSize - half + jx));
      const py = (r.risk_score / 100) * (boxSize * 0.85) + 0.25;
      const pz = Math.max(-half, Math.min(half, ((r.account_tx_count || 1) / maxTxCount) * boxSize - half + jz));
      const radius = 0.09 + (r.risk_score / 100) * 0.14;
      return { rec: r, pos: [px, py, pz] as [number, number, number], radius };
    });
  }, [records, boxSize, half]);

  const hoveredItem = hoveredId ? points.find((p) => p.rec.record_id === hoveredId) ?? null : null;

  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight position={[8, 14, 8]} intensity={1.3} castShadow />

      <Grid
        args={[12, 12]}
        sectionSize={2}
        cellSize={1}
        cellColor="#1E293B"
        sectionColor="#334155"
        position={[0, 0, 0]}
      />

      {/* Complete 3D Coordinate Bounding Cage (Bottom + Top + 4 Vertical Pillars) */}
      <group position={[0, boxSize * 0.45, 0]}>
        <Line
          points={[
            [-half, -half * 0.9, -half],
            [half, -half * 0.9, -half],
            [half, -half * 0.9, half],
            [-half, -half * 0.9, half],
            [-half, -half * 0.9, -half],
          ]}
          color="#334155"
          lineWidth={1}
        />
        <Line
          points={[
            [-half, half * 0.9, -half],
            [half, half * 0.9, -half],
            [half, half * 0.9, half],
            [-half, half * 0.9, half],
            [-half, half * 0.9, -half],
          ]}
          color="#334155"
          lineWidth={1}
        />
        <Line points={[[-half, -half * 0.9, -half], [-half, half * 0.9, -half]]} color="#1E293B" lineWidth={1} />
        <Line points={[[half, -half * 0.9, -half], [half, half * 0.9, -half]]} color="#1E293B" lineWidth={1} />
        <Line points={[[half, -half * 0.9, half], [half, half * 0.9, half]]} color="#1E293B" lineWidth={1} />
        <Line points={[[-half, -half * 0.9, half], [-half, half * 0.9, half]]} color="#1E293B" lineWidth={1} />
      </group>

      <Html position={[half + 0.5, 0.1, 0]} style={{ pointerEvents: 'none' }}>
        <span className="scene-axis-tick">X: Transaction Amount</span>
      </Html>
      <Html position={[-half - 0.3, boxSize * 0.88, 0]} style={{ pointerEvents: 'none' }}>
        <span className="scene-axis-tick">Y: Risk Score (0–100)</span>
      </Html>
      <Html position={[0, 0.1, half + 0.6]} style={{ pointerEvents: 'none' }}>
        <span className="scene-axis-tick">Z: Account Velocity Count</span>
      </Html>

      {points.map(({ rec, pos, radius }) => {
        const isSel = selectedRecordId === rec.record_id;
        const isHov = hoveredId === rec.record_id;
        return (
          <mesh
            key={rec.record_id}
            position={pos}
            castShadow
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
              setHoveredId(rec.record_id);
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              document.body.style.cursor = '';
              setHoveredId(null);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta > 5) return;
              onSelectRecord(rec);
            }}
          >
            <sphereGeometry args={[isSel || isHov ? radius * 1.35 : radius, 20, 20]} />
            <meshStandardMaterial
              color={isSel ? '#38BDF8' : SEVERITY_COLOR[rec.severity]}
              roughness={0.35}
              metalness={0.18}
            />
          </mesh>
        );
      })}

      {hoveredItem && (
        <Html
          position={[hoveredItem.pos[0], hoveredItem.pos[1] + 0.35, hoveredItem.pos[2]]}
          center
          zIndexRange={[50, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className="scene-tooltip-card">
            <strong>{hoveredItem.rec.record_id}</strong>
            <span>
              {hoveredItem.rec.city} · {hoveredItem.rec.detection_category}
            </span>
            <div className="scene-tooltip-val">
              Amount {fmt(hoveredItem.rec.amount)} · Risk {hoveredItem.rec.risk_score} ({hoveredItem.rec.severity})
            </div>
          </div>
        </Html>
      )}

      <OrbitControls ref={controlsRef} makeDefault enableDamping dampingFactor={0.08} minDistance={3} maxDistance={24} />
    </>
  );
}

export function Analytics3D({
  year,
  years,
  matrixRows,
  loading,
  onYearChange,
  onSelectState,
}: Analytics3DProps) {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('states');
  const [resetSignal, setResetSignal] = useState(0);

  // Tab A controls
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'State' | 'Union Territory'>('all');
  const [stateMetric, setStateMetric] = useState<'cases' | 'total_cases_5yr' | 'share'>('cases');
  const [focusedState, setFocusedState] = useState<string>('Telangana');

  // Tab C controls (Official Table 9A Crime Categories)
  const [crimeHeads, setCrimeHeads] = useState<CrimeHeadAnalyticsResponse | null>(null);

  // Tab D controls (Jurisdiction Comparison)
  const [compareList, setCompareList] = useState<string[]>([
    'Telangana',
    'Karnataka',
    'Uttar Pradesh',
    'Maharashtra',
  ]);

  // Tab E controls (Fraud Detection 3D)
  const [fraudData, setFraudData] = useState<FraudDetectionResponse | null>(null);
  const [severityFilter, setSeverityFilter] = useState<FraudSeverity | 'ALL'>('ALL');
  const [selectedAnomaly, setSelectedAnomaly] = useState<SuspiciousRecord | null>(null);

  useEffect(() => {
    fetchCrimeHeadAnalytics()
      .then(setCrimeHeads)
      .catch(() => setCrimeHeads(null));
    runFraudDetection({ limit: 200 })
      .then((res) => {
        setFraudData(res);
        if (res.records.length > 0) setSelectedAnomaly(res.records[0]);
      })
      .catch(() => setFraudData(null));
  }, []);

  // A. State-Wise 3D Bar Grid (36 jurisdictions in 6x6 or ranked layout)
  const { stateBars, stateLabels, filteredStates } = useMemo(() => {
    const filtered = matrixRows
      .filter((r) => categoryFilter === 'all' || r.category === categoryFilter)
      .sort((a, b) => Number(b[stateMetric]) - Number(a[stateMetric]));
    const maxVal = Math.max(1, ...filtered.map((r) => Number(r[stateMetric]) || 0));
    const cols = Math.min(9, Math.max(4, Math.ceil(Math.sqrt(filtered.length * 1.5))));
    const step = 1.05;
    const bars: BarNode[] = filtered.map((r, i) => {
      const val = Number(r[stateMetric]) || 0;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const totalRows = Math.ceil(filtered.length / cols);
      const x = (col - (cols - 1) / 2) * step;
      const z = (row - (totalRows - 1) / 2) * step;
      const ratio = val / maxVal;
      return {
        id: r.state_ut,
        x,
        z,
        height: Math.max(0.1, ratio * 3.8),
        width: 0.56,
        color: colorForRatio(ratio),
        title: `${r.state_ut} (#${r.rank})`,
        subtitle: `${r.category} · ${year}`,
        valueLabel:
          stateMetric === 'share' ? `${val.toFixed(1)}% national share` : `${fmt(val)} cases`,
        selectableState: r.state_ut,
      };
    });
    const labels = bars.slice(0, 10).map((b) => ({
      text: b.id.length > 11 ? `${b.id.slice(0, 10)}…` : b.id,
      x: b.x,
      z: b.z + 0.42,
    }));
    return { stateBars: bars, stateLabels: labels, filteredStates: filtered };
  }, [matrixRows, categoryFilter, stateMetric, year]);

  // B. 3D Historical Trends: Top 12 Jurisdictions (X) x 5 Years 2020..2024 (Z)
  const { trendBars, trendXLabels, trendZLabels, top12TrendRows } = useMemo(() => {
    const top12 = [...matrixRows].sort((a, b) => b.total_cases_5yr - a.total_cases_5yr).slice(0, 12);
    const yrs = years.length ? years : [2020, 2021, 2022, 2023, 2024];
    let maxVal = 1;
    for (const r of top12) {
      for (const y of yrs) {
        maxVal = Math.max(maxVal, Number(r.history[String(y)] ?? 0));
      }
    }
    const stepX = 0.9;
    const stepZ = 1.25;
    const bars: BarNode[] = [];
    const xLabels: Array<{ text: string; x: number; z: number }> = [];
    const zLabels: Array<{ text: string; x: number; z: number }> = [];

    top12.forEach((r, xi) => {
      const x = (xi - (top12.length - 1) / 2) * stepX;
      xLabels.push({ text: r.code.replace('IN-', ''), x, z: ((yrs.length - 1) / 2) * stepZ + 0.72 });
      yrs.forEach((y, zi) => {
        const z = (zi - (yrs.length - 1) / 2) * stepZ;
        const val = Number(r.history[String(y)] ?? 0);
        const ratio = val / maxVal;
        bars.push({
          id: `${r.state_ut}-${y}`,
          x,
          z,
          height: Math.max(0.08, ratio * 3.8),
          width: 0.48,
          color: colorForRatio(ratio),
          title: `${r.state_ut} · ${y}`,
          subtitle: 'Official Registered FIRs',
          valueLabel: `${fmt(val)} cases`,
          selectableState: r.state_ut,
        });
      });
    });

    yrs.forEach((y, zi) => {
      const z = (zi - (yrs.length - 1) / 2) * stepZ;
      zLabels.push({ text: String(y), x: (-(top12.length - 1) / 2) * stepX - 0.85, z });
    });

    return { trendBars: bars, trendXLabels: xLabels, trendZLabels: zLabels, top12TrendRows: top12 };
  }, [matrixRows, years]);

  // C. 3D Official Crime Category Matrix (Fraud Domain x Year from Table 9A)
  const { catBars, catXLabels, catZLabels } = useMemo(() => {
    if (!crimeHeads || !crimeHeads.domain_yearly.length) {
      return { catBars: [], catXLabels: [], catZLabels: [] };
    }
    const domains = [...new Set(crimeHeads.domain_yearly.map((d) => d.fraud_domain))];
    const catYears = [...new Set(crimeHeads.domain_yearly.map((d) => d.year))].sort((a, b) => a - b);
    const maxVal = Math.max(1, ...crimeHeads.domain_yearly.map((d) => d.total_cases));
    const lookup = new Map(
      crimeHeads.domain_yearly.map((d) => [`${d.fraud_domain}::${d.year}`, d.total_cases]),
    );

    const stepX = 1.8;
    const stepZ = 1.4;
    const bars: BarNode[] = [];
    const xLabels: Array<{ text: string; x: number; z: number }> = [];
    const zLabels: Array<{ text: string; x: number; z: number }> = [];

    const domainShortLabel = (dom: string) => {
      if (dom.includes('Financial')) return 'Financial';
      if (dom.includes('Intrusion')) return 'Intrusion';
      if (dom.includes('Harassment')) return 'Harassment';
      if (dom.includes('Identity')) return 'Identity';
      return 'Other';
    };

    domains.forEach((dom, xi) => {
      const x = (xi - (domains.length - 1) / 2) * stepX;
      xLabels.push({ text: domainShortLabel(dom), x, z: ((catYears.length - 1) / 2) * stepZ + 0.85 });
      catYears.forEach((y, zi) => {
        const z = (zi - (catYears.length - 1) / 2) * stepZ;
        const val = lookup.get(`${dom}::${y}`) ?? 0;
        const ratio = val / maxVal;
        bars.push({
          id: `${dom}-${y}`,
          x,
          z,
          height: Math.max(0.08, ratio * 3.8),
          width: 0.72,
          color: colorForRatio(ratio),
          title: dom,
          subtitle: `Table 9A National Year ${y}`,
          valueLabel: `${fmt(val)} cases`,
        });
      });
    });

    catYears.forEach((y, zi) => {
      const z = (zi - (catYears.length - 1) / 2) * stepZ;
      zLabels.push({ text: String(y), x: (-(domains.length - 1) / 2) * stepX - 1.15, z });
    });

    return { catBars: bars, catXLabels: xLabels, catZLabels: zLabels };
  }, [crimeHeads]);

  // D. 3D Multi-Jurisdiction Comparison (Selected States x 5 Years)
  const { compareBars, compareXLabels, compareZLabels, compareRows } = useMemo(() => {
    const selectedRows = matrixRows.filter((r) => compareList.includes(r.state_ut));
    const yrs = years.length ? years : [2020, 2021, 2022, 2023, 2024];
    let maxVal = 1;
    for (const r of selectedRows) {
      for (const y of yrs) {
        maxVal = Math.max(maxVal, Number(r.history[String(y)] ?? 0));
      }
    }
    const palette = ['#0284C7', '#0D9488', '#D97706', '#DC2626', '#7C3AED'];
    const stepX = 1.6;
    const stepZ = 1.25;
    const bars: BarNode[] = [];
    const xLabels: Array<{ text: string; x: number; z: number }> = [];
    const zLabels: Array<{ text: string; x: number; z: number }> = [];

    selectedRows.forEach((r, xi) => {
      const x = (xi - (selectedRows.length - 1) / 2) * stepX;
      xLabels.push({ text: r.state_ut, x, z: ((yrs.length - 1) / 2) * stepZ + 0.85 });
      yrs.forEach((y, zi) => {
        const z = (zi - (yrs.length - 1) / 2) * stepZ;
        const val = Number(r.history[String(y)] ?? 0);
        bars.push({
          id: `${r.state_ut}-${y}`,
          x,
          z,
          height: Math.max(0.08, (val / maxVal) * 3.8),
          width: 0.7,
          color: palette[xi % palette.length],
          title: `${r.state_ut} (${y})`,
          subtitle: `Rank #${r.rank} · 5-Yr CAGR ${r.cagr_5yr !== null ? `${r.cagr_5yr}%` : '—'}`,
          valueLabel: `${fmt(val)} cases`,
          selectableState: r.state_ut,
        });
      });
    });

    yrs.forEach((y, zi) => {
      const z = (zi - (yrs.length - 1) / 2) * stepZ;
      zLabels.push({ text: String(y), x: (-(selectedRows.length - 1) / 2) * stepX - 1.15, z });
    });

    return { compareBars: bars, compareXLabels: xLabels, compareZLabels: zLabels, compareRows: selectedRows };
  }, [matrixRows, compareList, years]);

  const filteredFraudRecords = useMemo(() => {
    if (!fraudData) return [];
    if (severityFilter === 'ALL') return fraudData.records;
    return fraudData.records.filter((r) => r.severity === severityFilter);
  }, [fraudData, severityFilter]);

  const toggleCompareState = (name: string) => {
    setCompareList((prev) => {
      if (prev.includes(name)) {
        return prev.length > 2 ? prev.filter((x) => x !== name) : prev;
      }
      return prev.length >= 5 ? [...prev.slice(1), name] : [...prev, name];
    });
  };

  return (
    <div className="view-container">
      <div className="page-header-row">
        <div>
          <span className="eyebrow-tag">
            <Box size={13} /> MULTI-DIMENSIONAL 3D &amp; COMPARATIVE ANALYTICS
          </span>
          <h1 className="page-title">3D Crime &amp; Fraud Analytics Workbench</h1>
          <p className="page-subtitle">
            Interactive WebGL 3D landscapes paired with synced 2D Spark SQL charts across all 36 Indian
            jurisdictions, historical trajectories, official Table 9A categories, and flagged transaction anomalies.
          </p>
        </div>

        <div className="header-actions-row">
          <span className="telemetry-pill">
            <Cpu size={13} />
            <span>Single-Context R3F WebGL + Recharts</span>
          </span>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setResetSignal((s) => s + 1)}
            title="Reset 3D camera angle"
          >
            <RotateCcw size={14} /> Reset Camera
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="analytics3d-tabs">
        {TAB_ITEMS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`analytics3d-tab ${active ? 'is-active' : ''}`}
              onClick={() => {
                setActiveTab(t.id);
                setResetSignal((s) => s + 1);
              }}
            >
              <Icon size={15} />
              <div>
                <strong>{t.label}</strong>
                <span>{t.subtitle}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* TAB A: 3D STATE-WISE CRIME ANALYSIS                               */}
      {/* ================================================================= */}
      {activeTab === 'states' && (
        <div className="analytics3d-workspace">
          <section className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <BarChart3 size={15} />
                <span>3D State-Wise Cybercrime Landscape ({year})</span>
              </div>
              <div className="header-mini-controls">
                <select
                  aria-label="Filter jurisdictions"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'all' | 'State' | 'Union Territory')}
                >
                  <option value="all">All 36 Jurisdictions</option>
                  <option value="State">States Only (28)</option>
                  <option value="Union Territory">UTs Only (8)</option>
                </select>
                <select
                  aria-label="Metric encoding"
                  value={stateMetric}
                  onChange={(e) => setStateMetric(e.target.value as 'cases' | 'total_cases_5yr' | 'share')}
                >
                  <option value="cases">Registered Cases ({year})</option>
                  <option value="total_cases_5yr">5-Year Cumulative (2020–2024)</option>
                  <option value="share">National Share (%)</option>
                </select>
                <select
                  aria-label="Active year"
                  value={year}
                  onChange={(e) => onYearChange(Number(e.target.value))}
                >
                  {years.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
            </div>

            {loading && stateBars.length === 0 ? (
              <Skeleton height={440} />
            ) : (
              <div className="canvas3d-stage">
                <VisibleCanvas shadows camera={{ position: [7.5, 6.2, 8.5], fov: 42 }}>
                  <Grid3DBarsScene
                    bars={stateBars}
                    xLabels={stateLabels}
                    maxScaleLabel={
                      stateMetric === 'share'
                        ? `${Math.max(1, ...filteredStates.map((r) => r.share)).toFixed(1)}%`
                        : fmt(Math.max(0, ...filteredStates.map((r) => Number(r[stateMetric]) || 0)))
                    }
                    midScaleLabel={
                      stateMetric === 'share'
                        ? `${(Math.max(1, ...filteredStates.map((r) => r.share)) / 2).toFixed(1)}%`
                        : fmt(Math.round(Math.max(0, ...filteredStates.map((r) => Number(r[stateMetric]) || 0)) / 2))
                    }
                    selectedId={focusedState}
                    resetSignal={resetSignal}
                    onSelectBar={(b) => {
                      if (b.selectableState) setFocusedState(b.selectableState);
                    }}
                  />
                </VisibleCanvas>
              </div>
            )}

            <div className="scene-legend-bar">
              <span>Low Volume</span>
              <div className="scene-legend-gradient" />
              <span>High Volume Hub</span>
              <span className="legend-hint">Drag to orbit · Scroll to zoom · Click bar to inspect</span>
            </div>
          </section>

          <section className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <span>Top 12 Comparison ({year}) · Click Dossier for Full Profile</span>
              </div>
              {focusedState && (
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={() => onSelectState(focusedState)}
                >
                  Open {focusedState} Dossier
                </button>
              )}
            </div>
            <div style={{ height: 390 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={filteredStates.slice(0, 12)}
                  layout="vertical"
                  margin={{ top: 6, right: 20, left: 10, bottom: 6 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis type="number" stroke="#64748B" fontSize={11} />
                  <YAxis type="category" dataKey="state_ut" width={140} stroke="#CBD5E1" fontSize={11} />
                  <ChartTooltip content={<StripeChartTooltip />} />
                  <Bar
                    dataKey={stateMetric}
                    name={stateMetric === 'share' ? 'Share %' : 'Cases'}
                    radius={[0, 4, 4, 0]}
                    onClick={(d) => d?.state_ut && setFocusedState(d.state_ut)}
                  >
                    {filteredStates.slice(0, 12).map((row) => (
                      <Cell
                        key={row.state_ut}
                        fill={row.state_ut === focusedState ? '#38BDF8' : '#0D9488'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB B: 3D HISTORICAL CRIME TRENDS (STATE x YEAR)                  */}
      {/* ================================================================= */}
      {activeTab === 'trends' && (
        <div className="analytics3d-workspace">
          <section className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <TrendingUp size={15} />
                <span>3D Historical Trajectory Matrix (Top 12 Jurisdictions × 2020–2024)</span>
              </div>
              <span className="muted-caption">Click any bar to spotlight state · Official annual time series</span>
            </div>
            {loading && trendBars.length === 0 ? (
              <Skeleton height={440} />
            ) : (
              <div className="canvas3d-stage">
                <VisibleCanvas shadows camera={{ position: [8.8, 6.6, 8.8], fov: 42 }}>
                  <Grid3DBarsScene
                    bars={trendBars}
                    gridExtent={14}
                    xLabels={trendXLabels}
                    zLabels={trendZLabels}
                    maxScaleLabel={fmt(Math.max(0, ...top12TrendRows.flatMap((r) => Object.values(r.history))))}
                    selectedId={focusedState}
                    resetSignal={resetSignal}
                    defaultCam={[8.8, 6.6, 8.8]}
                    onSelectBar={(b) => {
                      if (b.selectableState) setFocusedState(b.selectableState);
                    }}
                  />
                </VisibleCanvas>
              </div>
            )}
          </section>

          <section className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <span>Top 5 Jurisdictions Longitudinal Growth Curve (2020–2024)</span>
              </div>
              {focusedState && (
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={() => onSelectState(focusedState)}
                >
                  Open {focusedState} Dossier
                </button>
              )}
            </div>
            <div style={{ height: 390 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={(years.length ? years : [2020, 2021, 2022, 2023, 2024]).map((yr) => {
                    const entry: Record<string, number> = { year: yr };
                    top12TrendRows.slice(0, 5).forEach((r) => {
                      entry[r.state_ut] = Number(r.history[String(yr)] ?? 0);
                    });
                    return entry;
                  })}
                  margin={{ top: 10, right: 16, left: 10, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="year" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <ChartTooltip content={<StripeChartTooltip unit="cases" />} />
                  <Legend />
                  {top12TrendRows.slice(0, 5).map((r, i) => (
                    <ReLine
                      key={r.state_ut}
                      type="monotone"
                      dataKey={r.state_ut}
                      stroke={['#38BDF8', '#0D9488', '#F59E0B', '#EF4444', '#A78BFA'][i]}
                      strokeWidth={2.2}
                      dot={{ r: 3 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB C: 3D CRIME CATEGORY ANALYSIS (TABLE 9A)                      */}
      {/* ================================================================= */}
      {activeTab === 'categories' && (
        <div className="analytics3d-workspace">
          <section className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <Layers size={15} />
                <span>3D Crime Domain Evolution (Official Table 9A)</span>
              </div>
              <span className="muted-caption">
                Source: data/india_cyber_crimes.csv ({crimeHeads?.execution_duration_ms ?? '—'} ms in Spark SQL)
              </span>
            </div>
            {!crimeHeads ? (
              <Skeleton height={420} />
            ) : (
              <div className="canvas3d-stage">
                <VisibleCanvas shadows camera={{ position: [8.2, 6.2, 8.2], fov: 42 }}>
                  <Grid3DBarsScene
                    bars={catBars}
                    gridExtent={14}
                    xLabels={catXLabels}
                    zLabels={catZLabels}
                    maxScaleLabel={fmt(Math.max(0, ...crimeHeads.domain_yearly.map((d) => d.total_cases)))}
                    midScaleLabel={fmt(Math.round(Math.max(0, ...crimeHeads.domain_yearly.map((d) => d.total_cases)) / 2))}
                    resetSignal={resetSignal}
                    defaultCam={[8.2, 6.2, 8.2]}
                  />
                </VisibleCanvas>
              </div>
            )}
          </section>

          <section className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <span>Statutory Cybercrime &amp; Fraud Heads (Table 9A)</span>
              </div>
            </div>
            {!crimeHeads ? (
              <Skeleton height={380} />
            ) : (
              <div className="table-scroll" style={{ maxHeight: 400 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Crime Head</th>
                      <th>Assigned Fraud Domain</th>
                      <th>Cases</th>
                    </tr>
                  </thead>
                  <tbody>
                    {crimeHeads.top_crime_heads.map((ch) => (
                      <tr key={ch.crime_head}>
                        <td>{ch.crime_head}</td>
                        <td><span className="status-badge">{ch.fraud_domain}</span></td>
                        <td className="mono-cell">{fmt(ch.total_cases)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB D: 3D JURISDICTION COMPARISON                                 */}
      {/* ================================================================= */}
      {activeTab === 'compare' && (
        <div className="analytics3d-workspace">
          <section className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <GitCompare size={15} />
                <span>3D Multi-State Comparison ({compareList.length} selected)</span>
              </div>
              <span className="muted-caption">Toggle 2 to 5 jurisdictions below to compare across 2020–2024</span>
            </div>

            <div className="compare-chip-pool">
              {matrixRows.slice(0, 16).map((r) => {
                const active = compareList.includes(r.state_ut);
                return (
                  <button
                    key={r.state_ut}
                    type="button"
                    className={`filter-pill ${active ? 'is-active' : ''}`}
                    onClick={() => toggleCompareState(r.state_ut)}
                  >
                    {r.state_ut}
                  </button>
                );
              })}
            </div>

            {loading && compareBars.length === 0 ? (
              <Skeleton height={440} />
            ) : (
              <div className="canvas3d-stage" style={{ marginTop: 12 }}>
                <VisibleCanvas shadows camera={{ position: [7.6, 5.8, 8.2], fov: 42 }}>
                  <Grid3DBarsScene
                    bars={compareBars}
                    gridExtent={12}
                    xLabels={compareXLabels}
                    zLabels={compareZLabels}
                    maxScaleLabel={fmt(Math.max(0, ...compareRows.flatMap((r) => Object.values(r.history))))}
                    selectedId={focusedState}
                    resetSignal={resetSignal}
                    defaultCam={[7.6, 5.8, 8.2]}
                    onSelectBar={(b) => {
                      if (b.selectableState) setFocusedState(b.selectableState);
                    }}
                  />
                </VisibleCanvas>
              </div>
            )}
          </section>

          <section className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <span>Comparative Metrics Summary ({year})</span>
              </div>
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Jurisdiction</th>
                    <th>Rank</th>
                    <th>Cases ({year})</th>
                    <th>YoY %</th>
                    <th>5-Yr CAGR</th>
                    <th>5-Yr Total</th>
                  </tr>
                </thead>
                <tbody>
                  {compareRows.map((r) => (
                    <tr
                      key={r.state_ut}
                      className="clickable-row"
                      onClick={() => onSelectState(r.state_ut)}
                    >
                      <td><strong>{r.state_ut}</strong></td>
                      <td className="mono-cell">#{r.rank}</td>
                      <td className="mono-cell">{fmt(r.cases)}</td>
                      <td className="mono-cell">
                        {r.yoy_change !== null ? `${r.yoy_change > 0 ? '+' : ''}${r.yoy_change}%` : '—'}
                      </td>
                      <td className="mono-cell">{r.cagr_5yr !== null ? `${r.cagr_5yr}%` : '—'}</td>
                      <td className="mono-cell">{fmt(r.total_cases_5yr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB E: 3D FRAUD DETECTION ANALYTICS                               */}
      {/* ================================================================= */}
      {activeTab === 'fraud' && (
        <div className="analytics3d-workspace">
          <section className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <ShieldAlert size={15} />
                <span>3D Suspicious Transaction Anomaly Space</span>
              </div>
              <div className="header-mini-controls">
                <select
                  aria-label="Filter anomaly severity"
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value as FraudSeverity | 'ALL')}
                >
                  <option value="ALL">All Severities ({fraudData?.records.length ?? 0})</option>
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="LOW">LOW</option>
                </select>
              </div>
            </div>

            <div className="notice-banner notice-banner--warn" style={{ marginBottom: 12 }}>
              <AlertTriangle size={15} />
              <span>
                {fraudData?.provenance_notice ||
                  'Algorithmically flagged transaction anomalies from Spark SQL Window rules (not ground-truth fraud labels).'}
              </span>
            </div>

            {!fraudData ? (
              <Skeleton height={380} />
            ) : (
              <div className="canvas3d-stage">
                <VisibleCanvas shadows camera={{ position: [7.5, 6.0, 8.2], fov: 44 }}>
                  <FraudScatterScene
                    records={filteredFraudRecords}
                    selectedRecordId={selectedAnomaly?.record_id ?? null}
                    onSelectRecord={setSelectedAnomaly}
                    resetSignal={resetSignal}
                  />
                </VisibleCanvas>
              </div>
            )}

            <div className="scene-legend-bar">
              {(Object.keys(SEVERITY_COLOR) as FraudSeverity[]).map((sev) => (
                <span key={sev} className="legend-dot-item">
                  <span className="legend-dot" style={{ background: SEVERITY_COLOR[sev] }} />
                  {sev}
                </span>
              ))}
              <span className="legend-hint">Click any sphere to inspect flagged transaction evidence</span>
            </div>
          </section>

          <section className="panel-card">
            <div className="panel-card-header">
              <div className="panel-card-title">
                <span>Detection Categories &amp; Selected Record Inspection</span>
              </div>
            </div>

            {fraudData && (
              <>
                <div style={{ height: 210, marginBottom: 14 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={fraudData.by_category}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis type="number" stroke="#64748B" fontSize={11} />
                      <YAxis type="category" dataKey="category" width={185} stroke="#CBD5E1" fontSize={11} />
                      <ChartTooltip content={<StripeChartTooltip />} />
                      <Bar dataKey="count" name="Flagged Records" fill="#D97706" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {selectedAnomaly && (
                  <div className="selected-anomaly-box">
                    <div className="evidence-grid">
                      <div><span>Record ID</span><strong>{selectedAnomaly.record_id}</strong></div>
                      <div><span>Account</span><strong>{selectedAnomaly.account_id}</strong></div>
                      <div><span>Amount</span><strong>{fmt(selectedAnomaly.amount)}</strong></div>
                      <div><span>City Hub</span><strong>{selectedAnomaly.city}</strong></div>
                      <div><span>Risk Score</span><strong>{selectedAnomaly.risk_score} ({selectedAnomaly.severity})</strong></div>
                      <div><span>Status</span><strong>{selectedAnomaly.investigation_status}</strong></div>
                    </div>
                    <p className="muted-caption" style={{ marginTop: 8 }}>
                      <strong>Trigger Reason:</strong> {selectedAnomaly.detection_reason}
                    </p>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
