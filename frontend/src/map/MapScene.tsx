// The 3D India Scene: Balanced studio lighting, selectable unit-extruded state meshes
// with clean perimeter outlines, mode-aware encodings (Prism, Column, Bubble, Bar Matrix, Flat),
// optional city-hub pins for transaction anomalies, drag-safe picking, and informative tooltips.

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { project, type ProjectedFeature } from '../lib/geo';
import { toScene, type Frame } from './geometry';
import { divergingRampColor, rampColor, StateMesh } from './StateMesh';
import { CameraRig } from './CameraRig';
import { useMotionReduced } from '../motion-preferences';
import { BASEPLATE_DEPTH, type RenderMode3D } from './useMapData';

export interface CityMarker {
  name: string;
  lon: number;
  lat: number;
  value: number;
  subtitle: string;
}

export interface MapSceneProps {
  ordered: ProjectedFeature[];
  frame: Frame;
  geometries: Map<string, THREE.ExtrudeGeometry>;
  perimeters: Map<string, THREE.BufferGeometry>;
  depths: Map<string, number>;
  metricHeights: Map<string, number>;
  intensity: Map<string, number>;
  signedIntensity?: Map<string, number>;
  colorScale?: 'sequential' | 'diverging';
  cases: Map<string, number>;
  selected: string | null;
  compareTarget?: string | null;
  hovered: string | null;
  year: number;
  onHover: (name: string | null) => void;
  onSelect: (name: string) => void;
  dark: boolean;
  compact?: boolean;
  showBorders?: boolean;
  showLabels?: boolean;
  renderMode?: RenderMode3D;
  metricName?: string;
  valueFormatter?: (v: number) => string;
  cityMarkers?: CityMarker[];
  motionReduced?: boolean;
}

function getEffectiveElevation(
  name: string,
  renderMode: RenderMode3D,
  depths: Map<string, number> | undefined,
  metricHeights: Map<string, number> | undefined,
  cases: Map<string, number>,
  maxAbs: number,
): number {
  const polyDepth = depths?.get(name) ?? BASEPLATE_DEPTH;
  const metricD = metricHeights?.get(name) ?? polyDepth;
  if (renderMode === 'column') {
    return polyDepth + Math.max(0.14, metricD * 2.8);
  }
  if (renderMode === 'bar_matrix') {
    return polyDepth + Math.max(0.14, metricD * 3.0);
  }
  if (renderMode === 'bubble') {
    const val = Math.abs(cases.get(name) ?? 0);
    const radius = 0.08 + Math.sqrt(val / Math.max(1, maxAbs)) * 0.32;
    return polyDepth + 0.08 + radius * 2;
  }
  return polyDepth;
}

function GroundShadowPlane({ dark }: { dark: boolean }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.008, 0]} receiveShadow>
      <planeGeometry args={[48, 48]} />
      <shadowMaterial opacity={dark ? 0.42 : 0.2} color="#020617" />
    </mesh>
  );
}

/** Static architectural pin highlighting selected/compared jurisdictions (no spinning neon ring). */
function JurisdictionPin({
  feature,
  frame,
  elevation,
  accentColor = '#38BDF8',
}: {
  feature: ProjectedFeature;
  frame: Frame;
  elevation: number;
  accentColor?: string;
}) {
  const [x, z] = toScene(feature.centroid[0], feature.centroid[1], frame);
  const stemHeight = 0.24;
  return (
    <group position={[x, elevation, z]}>
      <mesh position={[0, stemHeight / 2, 0]}>
        <cylinderGeometry args={[0.006, 0.006, stemHeight, 8]} />
        <meshBasicMaterial color={accentColor} />
      </mesh>
      <mesh position={[0, stemHeight, 0]}>
        <sphereGeometry args={[0.042, 16, 16]} />
        <meshBasicMaterial color={accentColor} />
      </mesh>
    </group>
  );
}

function StateLabels({
  ordered,
  frame,
  renderMode,
  depths,
  metricHeights,
  cases,
  maxAbs,
  intensity,
  selected,
  compareTarget,
  hovered,
  compact,
}: {
  ordered: ProjectedFeature[];
  frame: Frame;
  renderMode: RenderMode3D;
  depths?: Map<string, number>;
  metricHeights?: Map<string, number>;
  cases: Map<string, number>;
  maxAbs: number;
  intensity: Map<string, number>;
  selected: string | null;
  compareTarget?: string | null;
  hovered: string | null;
  compact: boolean;
}) {
  const labels = useMemo(() => {
    const forced = new Set<string>();
    if (selected) forced.add(selected);
    if (compareTarget) forced.add(compareTarget);
    if (hovered) forced.add(hovered);
    const limit = compact ? 2 : 6;
    const rest = ordered
      .filter((f) => !forced.has(f.name) && cases.has(f.name))
      .sort((a, b) => (intensity.get(b.name) ?? 0) - (intensity.get(a.name) ?? 0))
      .slice(0, limit);
    return [...forced, ...rest.map((f) => f.name)];
  }, [ordered, intensity, selected, compareTarget, hovered, compact, cases]);

  const byName = useMemo(() => new Map(ordered.map((f) => [f.name, f])), [ordered]);

  return (
    <>
      {labels.map((name) => {
        const f = byName.get(name);
        if (!f) return null;
        const [x, z] = toScene(f.centroid[0], f.centroid[1], frame);
        const isSel = name === selected;
        const isComp = name === compareTarget;
        const isHov = name === hovered;
        const active = isSel || isComp || isHov;
        const elevation =
          getEffectiveElevation(name, renderMode, depths, metricHeights, cases, maxAbs) + 0.14;
        return (
          <Html
            key={name}
            position={[x, elevation, z]}
            center
            zIndexRange={[20, 0]}
            style={{ pointerEvents: 'none', userSelect: 'none' }}
          >
            <div
              style={{
                fontFamily: 'var(--font-sans, sans-serif)',
                fontWeight: active ? 600 : 500,
                fontSize: compact ? '10.5px' : '11.5px',
                letterSpacing: '0.01em',
                color: isSel ? '#F8FAFC' : isComp ? '#FDE68A' : 'rgba(226, 232, 240, 0.9)',
                background: active ? 'rgba(15, 23, 42, 0.94)' : 'rgba(15, 23, 42, 0.78)',
                border: isSel
                  ? '1px solid #38BDF8'
                  : isComp
                    ? '1px solid #F59E0B'
                    : '1px solid rgba(148, 163, 184, 0.24)',
                padding: active ? '2px 8px' : '1px 6px',
                borderRadius: '4px',
                whiteSpace: 'nowrap',
                transform: 'translateY(-4px)',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.45)',
              }}
            >
              {name}
            </div>
          </Html>
        );
      })}
    </>
  );
}

function HoverTooltip({
  feature,
  cases,
  frame,
  year,
  metricName = 'Registered cases',
  valueFormatter,
  elevation = 0.4,
}: {
  feature: ProjectedFeature;
  cases: Map<string, number>;
  frame: Frame;
  year: number;
  metricName?: string;
  valueFormatter?: (v: number) => string;
  elevation?: number;
}) {
  const [x, z] = toScene(feature.centroid[0], feature.centroid[1], frame);
  const hasValue = cases.has(feature.name);
  const val = cases.get(feature.name) ?? 0;

  const formattedVal = !hasValue
    ? 'No telemetry'
    : valueFormatter
      ? valueFormatter(val)
      : val.toLocaleString('en-IN');

  return (
    <Html
      position={[x, elevation + 0.34, z]}
      center
      zIndexRange={[45, 0]}
      style={{ pointerEvents: 'none', userSelect: 'none' }}
    >
      <div
        style={{
          background: 'rgba(15, 23, 42, 0.97)',
          border: '1px solid rgba(148, 163, 184, 0.35)',
          borderRadius: 8,
          padding: '9px 13px',
          minWidth: 185,
          boxShadow: '0 10px 28px rgba(0, 0, 0, 0.55)',
          pointerEvents: 'none',
          transform: 'translateY(-12px)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ fontWeight: 700, fontSize: '13px', color: '#F8FAFC' }}>
            {feature.name}
          </span>
          <span
            style={{
              fontFamily: 'var(--font-mono, monospace)',
              fontWeight: 600,
              fontSize: '9px',
              color: '#93C5FD',
              background: 'rgba(56, 189, 248, 0.14)',
              padding: '2px 5px',
              borderRadius: '3px',
            }}
          >
            {feature.code} · {feature.category === 'Union Territory' ? 'UT' : 'STATE'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6 }}>
          <span
            style={{
              fontFamily: 'var(--font-mono, monospace)',
              fontWeight: 700,
              fontSize: '18px',
              color: hasValue ? '#38BDF8' : '#94A3B8',
            }}
          >
            {formattedVal}
          </span>
          <span
            style={{
              fontFamily: 'var(--font-mono, monospace)',
              fontSize: '9.5px',
              color: '#94A3B8',
              textTransform: 'uppercase',
            }}
          >
            {metricName} ({year})
          </span>
        </div>

        <div
          style={{
            marginTop: 6,
            paddingTop: 5,
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            fontSize: '10px',
            color: '#94A3B8',
          }}
        >
          Click to inspect {feature.name}
        </div>
      </div>
    </Html>
  );
}

function AdaptiveCameraFov() {
  const { camera, size } = useThree();

  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera) || size.width === 0 || size.height === 0) return;
    const horizontalFov = THREE.MathUtils.degToRad(48);
    const aspect = size.width / size.height;
    const verticalFov = 2 * Math.atan(Math.tan(horizontalFov / 2) / aspect);
    camera.fov = THREE.MathUtils.radToDeg(
      Math.max(THREE.MathUtils.degToRad(36), Math.min(1.4, verticalFov)),
    );
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);

  return null;
}

export function MapScene({
  ordered,
  frame,
  geometries,
  perimeters,
  depths,
  metricHeights,
  intensity,
  signedIntensity,
  colorScale = 'sequential',
  cases,
  selected,
  compareTarget = null,
  hovered,
  year,
  onHover,
  onSelect,
  dark,
  compact = false,
  showBorders = true,
  showLabels = true,
  renderMode = 'prism',
  metricName = 'Registered cases',
  valueFormatter,
  cityMarkers = [],
  motionReduced = false,
}: MapSceneProps) {
  const reduce = useMotionReduced() || motionReduced;
  const hoveredFeature = hovered ? ordered.find((f) => f.name === hovered) ?? null : null;
  const selectedFeature = selected ? ordered.find((f) => f.name === selected) ?? null : null;
  const compareFeature = compareTarget
    ? ordered.find((f) => f.name === compareTarget) ?? null
    : null;
  const latitudes = ordered.map((feature) => feature.centroid[1]);
  const minLatitude = latitudes.length ? Math.min(...latitudes) : 0;
  const maxLatitude = latitudes.length ? Math.max(...latitudes) : 1;
  const latitudeRange = maxLatitude - minLatitude || 1;
  const maxAbs = useMemo(
    () => Math.max(...Array.from(cases.values()).map((v) => Math.abs(v)), 1),
    [cases],
  );

  const primitiveColor = (name: string) => {
    if (!cases.has(name)) return '#334155';
    const base =
      colorScale === 'diverging'
        ? divergingRampColor(signedIntensity?.get(name) ?? 0)
        : rampColor(intensity.get(name) ?? 0);
    if (selected === name) base.lerp(new THREE.Color('#38BDF8'), 0.45);
    else if (compareTarget === name) base.lerp(new THREE.Color('#F59E0B'), 0.45);
    else if (hovered === name) base.lerp(new THREE.Color('#E2E8F0'), 0.25);
    return `#${base.getHexString()}`;
  };

  return (
    <>
      <AdaptiveCameraFov />
      <CameraRig />

      {/* Balanced neutral studio lighting for legible architectural terrain relief */}
      <ambientLight intensity={dark ? 0.58 : 0.78} />
      <hemisphereLight args={['#E0F2FE', '#0F172A', 0.52]} />
      <directionalLight
        position={[9, 15, 8]}
        intensity={dark ? 1.35 : 1.5}
        color="#FFFDF7"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-camera-far={45}
        shadow-bias={-0.0003}
      />
      <directionalLight position={[-9, 7, -7]} intensity={0.42} color="#CBD5E1" />

      <GroundShadowPlane dark={dark} />

      {ordered.map((f) => {
        const geom = geometries.get(f.name);
        const perim = perimeters.get(f.name);
        if (!geom || !perim) return null;
        const depth = depths.get(f.name) ?? BASEPLATE_DEPTH;
        const hasVal = cases.has(f.name);
        const val = cases.get(f.name) ?? 0;
        return (
          <StateMesh
            key={f.name}
            name={f.name}
            geometry={geom}
            perimeterGeometry={perim}
            targetDepth={depth}
            intensity={intensity.get(f.name) ?? 0}
            signedIntensity={signedIntensity?.get(f.name) ?? 0}
            colorScale={colorScale}
            noDataOrZero={!hasVal || (colorScale === 'sequential' && val === 0)}
            isSelected={selected === f.name}
            isCompareTarget={compareTarget === f.name}
            isHovered={hovered === f.name}
            showBorders={showBorders}
            introDelay={reduce ? 0 : ((maxLatitude - f.centroid[1]) / latitudeRange) * 0.45}
            onHover={onHover}
            onSelect={onSelect}
          />
        );
      })}

      {/* 3D Column Mode: Cylindrical Pillars over Flat Baseplate */}
      {renderMode === 'column' &&
        ordered.map((f) => {
          if (!cases.has(f.name)) return null;
          const [x, z] = toScene(f.centroid[0], f.centroid[1], frame);
          const d = metricHeights.get(f.name) ?? 0.1;
          const colHeight = Math.max(0.14, d * 2.8);
          return (
            <mesh
              key={`col-${f.name}`}
              position={[x, BASEPLATE_DEPTH + colHeight / 2, z]}
              castShadow
              onClick={(e) => {
                e.stopPropagation();
                if (e.delta > 5) return;
                onSelect(f.name);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
                onHover(f.name);
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                document.body.style.cursor = '';
                onHover(null);
              }}
            >
              <cylinderGeometry args={[0.075, 0.075, colHeight, 16]} />
              <meshStandardMaterial
                color={primitiveColor(f.name)}
                roughness={0.38}
                metalness={0.22}
              />
            </mesh>
          );
        })}

      {/* 3D Bubble Mode: Volume-Encoded Spheres over Flat Baseplate */}
      {renderMode === 'bubble' &&
        ordered.map((f) => {
          if (!cases.has(f.name)) return null;
          const [x, z] = toScene(f.centroid[0], f.centroid[1], frame);
          const count = Math.abs(cases.get(f.name) ?? 0);
          const radius = 0.08 + Math.sqrt(count / maxAbs) * 0.32;
          return (
            <mesh
              key={`bubble-${f.name}`}
              position={[x, BASEPLATE_DEPTH + radius + 0.08, z]}
              castShadow
              onClick={(e) => {
                e.stopPropagation();
                if (e.delta > 5) return;
                onSelect(f.name);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
                onHover(f.name);
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                document.body.style.cursor = '';
                onHover(null);
              }}
            >
              <sphereGeometry args={[radius, 24, 24]} />
              <meshStandardMaterial
                color={primitiveColor(f.name)}
                roughness={0.32}
                metalness={0.18}
                transparent
                opacity={0.92}
              />
            </mesh>
          );
        })}

      {/* 3D Bar Matrix Mode: Precision Rectangular Towers over Flat Baseplate */}
      {renderMode === 'bar_matrix' &&
        ordered.map((f) => {
          if (!cases.has(f.name)) return null;
          const [x, z] = toScene(f.centroid[0], f.centroid[1], frame);
          const d = metricHeights.get(f.name) ?? 0.1;
          const barHeight = Math.max(0.14, d * 3.0);
          return (
            <mesh
              key={`bar-${f.name}`}
              position={[x, BASEPLATE_DEPTH + barHeight / 2, z]}
              castShadow
              onClick={(e) => {
                e.stopPropagation();
                if (e.delta > 5) return;
                onSelect(f.name);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
                onHover(f.name);
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                document.body.style.cursor = '';
                onHover(null);
              }}
            >
              <boxGeometry args={[0.13, barHeight, 0.13]} />
              <meshStandardMaterial
                color={primitiveColor(f.name)}
                roughness={0.38}
                metalness={0.2}
              />
            </mesh>
          );
        })}

      {/* City-Hub Markers (used e.g. in Suspicious Transaction Anomalies mode) */}
      {cityMarkers.map((cm) => {
        const [px, py] = project(cm.lon, cm.lat);
        const [x, z] = toScene(px, py, frame);
        const baseElev = depths.get('Karnataka') ?? BASEPLATE_DEPTH;
        const h = Math.max(0.18, Math.min(0.95, 0.15 + cm.value * 0.08));
        return (
          <group key={cm.name} position={[x, baseElev, z]}>
            <mesh position={[0, h / 2, 0]} castShadow>
              <cylinderGeometry args={[0.032, 0.045, h, 14]} />
              <meshStandardMaterial color="#F59E0B" roughness={0.35} metalness={0.2} />
            </mesh>
            <Html position={[0, h + 0.14, 0]} center zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
              <div
                style={{
                  background: 'rgba(15, 23, 42, 0.92)',
                  border: '1px solid #F59E0B',
                  color: '#FEF3C7',
                  fontSize: '10px',
                  fontFamily: 'var(--font-mono, monospace)',
                  padding: '2px 6px',
                  borderRadius: 4,
                  whiteSpace: 'nowrap',
                }}
              >
                {cm.name}: {cm.value}
              </div>
            </Html>
          </group>
        );
      })}

      {/* Clean Architectural Selection Pin */}
      {selectedFeature && (
        <JurisdictionPin
          feature={selectedFeature}
          frame={frame}
          elevation={getEffectiveElevation(
            selectedFeature.name,
            renderMode,
            depths,
            metricHeights,
            cases,
            maxAbs,
          )}
          accentColor="#38BDF8"
        />
      )}

      {compareFeature && (
        <JurisdictionPin
          feature={compareFeature}
          frame={frame}
          elevation={getEffectiveElevation(
            compareFeature.name,
            renderMode,
            depths,
            metricHeights,
            cases,
            maxAbs,
          )}
          accentColor="#F59E0B"
        />
      )}

      {showLabels && (
        <StateLabels
          ordered={ordered}
          frame={frame}
          renderMode={renderMode}
          depths={depths}
          metricHeights={metricHeights}
          cases={cases}
          maxAbs={maxAbs}
          intensity={intensity}
          selected={selected}
          compareTarget={compareTarget}
          hovered={hovered}
          compact={compact}
        />
      )}

      {hoveredFeature && (
        <HoverTooltip
          feature={hoveredFeature}
          cases={cases}
          frame={frame}
          year={year}
          metricName={metricName}
          valueFormatter={valueFormatter}
          elevation={getEffectiveElevation(
            hoveredFeature.name,
            renderMode,
            depths,
            metricHeights,
            cases,
            maxAbs,
          )}
        />
      )}
    </>
  );
}
