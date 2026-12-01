// Selectable Jurisdiction in the 3D scene: unit-extruded geometry animated smoothly via scale.y,
// crisp roof perimeter borders, institutional cartographic palette, drag-safe click, and GPU cleanup.

import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useMotionReduced } from '../motion-preferences';

export interface StateMeshProps {
  name: string;
  geometry: THREE.ExtrudeGeometry;
  perimeterGeometry: THREE.BufferGeometry;
  targetDepth: number;
  intensity: number;
  /** Signed intensity in [-1, 1] when displaying diverging metrics like YoY % change */
  signedIntensity?: number;
  colorScale?: 'sequential' | 'diverging';
  noDataOrZero?: boolean;
  isSelected: boolean;
  isCompareTarget?: boolean;
  isHovered: boolean;
  showBorders?: boolean;
  introDelay?: number;
  onHover: (name: string | null) => void;
  onSelect: (name: string) => void;
}

/** Institutional cartographic sequential scale (Deep Slate -> Steel Cyan -> Teal -> Amber -> Crimson) */
const SEQ_RAMP = ['#1A2736', '#0E7490', '#0D9488', '#D97706', '#DC2626'] as const;

export function rampColor(intensity: number): THREE.Color {
  const t = Math.min(1, Math.max(0, intensity));
  if (t <= 0.15) return new THREE.Color(SEQ_RAMP[0]).lerp(new THREE.Color(SEQ_RAMP[1]), t / 0.15);
  if (t <= 0.42) return new THREE.Color(SEQ_RAMP[1]).lerp(new THREE.Color(SEQ_RAMP[2]), (t - 0.15) / 0.27);
  if (t <= 0.72) return new THREE.Color(SEQ_RAMP[2]).lerp(new THREE.Color(SEQ_RAMP[3]), (t - 0.42) / 0.30);
  return new THREE.Color(SEQ_RAMP[3]).lerp(new THREE.Color(SEQ_RAMP[4]), (t - 0.72) / 0.28);
}

/** Diverging scale for YoY growth / contraction (Cyan-Blue < 0%, Neutral Slate 0%, Amber/Crimson > 0%) */
export function divergingRampColor(signed: number): THREE.Color {
  const s = Math.max(-1, Math.min(1, signed));
  const neutral = new THREE.Color('#2A394A');
  if (s < 0) {
    return neutral.lerp(new THREE.Color('#0284C7'), Math.abs(s));
  }
  if (s < 0.45) {
    return neutral.lerp(new THREE.Color('#D97706'), s / 0.45);
  }
  return new THREE.Color('#D97706').lerp(new THREE.Color('#DC2626'), (s - 0.45) / 0.55);
}

function StateMeshImpl({
  name,
  geometry,
  perimeterGeometry,
  targetDepth,
  intensity,
  signedIntensity = 0,
  colorScale = 'sequential',
  noDataOrZero = false,
  isSelected,
  isCompareTarget = false,
  isHovered,
  showBorders = true,
  introDelay = 0,
  onHover,
  onSelect,
}: StateMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const lineRef = useRef<THREE.LineSegments>(null);
  const groupRef = useRef<THREE.Group>(null);
  const introElapsed = useRef(-introDelay);
  const currentDepth = useRef(targetDepth);
  const reducedMotion = useMotionReduced();

  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.scale.y = Math.max(0.01, targetDepth);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const baseColor = useMemo(() => {
    if (noDataOrZero) return new THREE.Color('#222B38');
    return colorScale === 'diverging'
      ? divergingRampColor(signedIntensity)
      : rampColor(intensity);
  }, [intensity, signedIntensity, colorScale, noDataOrZero]);

  const color = useMemo(() => {
    const c = baseColor.clone();
    if (isSelected) {
      c.lerp(new THREE.Color('#38BDF8'), 0.42);
    } else if (isCompareTarget) {
      c.lerp(new THREE.Color('#F59E0B'), 0.42);
    } else if (isHovered) {
      c.lerp(new THREE.Color('#E2E8F0'), 0.25);
    }
    return c;
  }, [baseColor, isSelected, isCompareTarget, isHovered]);

  const emissive = useMemo(() => {
    if (isSelected) return new THREE.Color('#0EA5E9').multiplyScalar(0.18);
    if (isCompareTarget) return new THREE.Color('#F59E0B').multiplyScalar(0.16);
    if (isHovered) return new THREE.Color('#94A3B8').multiplyScalar(0.14);
    return new THREE.Color('#000000');
  }, [isSelected, isCompareTarget, isHovered]);

  const targetColor = useRef(color.clone());
  const targetEmissive = useRef(emissive.clone());
  targetColor.current.copy(color);
  targetEmissive.current.copy(emissive);

  const edgeColor = useMemo(() => {
    if (isSelected) return new THREE.Color('#F8FAFC');
    if (isCompareTarget) return new THREE.Color('#FBBF24');
    if (isHovered) return new THREE.Color('#7DD3FC');
    return new THREE.Color('#334155');
  }, [isSelected, isCompareTarget, isHovered]);

  const materials = useMemo(() => {
    const cap = new THREE.MeshStandardMaterial({
      color: color.clone(),
      emissive: emissive.clone(),
      roughness: 0.54,
      metalness: 0.08,
      flatShading: false,
    });
    const side = new THREE.MeshStandardMaterial({
      color: color.clone().multiplyScalar(0.58),
      emissive: emissive.clone().multiplyScalar(0.25),
      roughness: 0.68,
      metalness: 0.14,
      flatShading: true,
    });
    return [cap, side] as [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      materials[0].dispose();
      materials[1].dispose();
    };
  }, [materials]);

  useEffect(() => {
    return () => {
      if (document.body.style.cursor === 'pointer') {
        document.body.style.cursor = '';
      }
    };
  }, []);

  useFrame((_, delta) => {
    const safeDelta = Math.min(delta, 0.05);
    if (meshRef.current) {
      if (reducedMotion) {
        currentDepth.current = targetDepth;
      } else {
        currentDepth.current = THREE.MathUtils.damp(currentDepth.current, targetDepth, 11, safeDelta);
      }
      meshRef.current.scale.y = Math.max(0.01, currentDepth.current);
      if (lineRef.current) {
        lineRef.current.position.y = currentDepth.current + 0.004;
      }

      const [cap, side] = meshRef.current.material as [
        THREE.MeshStandardMaterial,
        THREE.MeshStandardMaterial,
      ];
      if (reducedMotion) {
        cap.color.copy(targetColor.current);
        side.color.copy(targetColor.current).multiplyScalar(isSelected ? 0.72 : 0.56);
        cap.emissive.copy(targetEmissive.current);
        side.emissive.copy(targetEmissive.current).multiplyScalar(0.25);
      } else {
        const blend = 1 - Math.exp(-safeDelta * 10);
        cap.color.lerp(targetColor.current, blend);
        side.color.lerp(
          targetColor.current.clone().multiplyScalar(isSelected ? 0.72 : 0.56),
          blend,
        );
        cap.emissive.lerp(targetEmissive.current, blend);
        side.emissive.lerp(targetEmissive.current.clone().multiplyScalar(0.25), blend);
      }
    }

    if (!groupRef.current) return;
    const liftY = isSelected ? 0.065 : isCompareTarget ? 0.045 : isHovered ? 0.03 : 0;

    if (reducedMotion) {
      groupRef.current.position.y = liftY;
      return;
    }

    if (introElapsed.current < 0.75) {
      introElapsed.current += safeDelta;
      const progress = THREE.MathUtils.clamp(introElapsed.current / 0.75, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      groupRef.current.position.y = -0.35 * (1 - eased) + liftY;
      return;
    }

    groupRef.current.position.y = THREE.MathUtils.damp(
      groupRef.current.position.y,
      liftY,
      12,
      safeDelta,
    );
  });

  return (
    <group ref={groupRef}>
      <mesh
        ref={meshRef}
        geometry={geometry}
        material={materials}
        castShadow
        receiveShadow
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
          onHover(name);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          document.body.style.cursor = '';
          onHover(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta > 5) return;
          onSelect(name);
        }}
      />

      {showBorders && (
        <lineSegments
          ref={lineRef}
          geometry={perimeterGeometry}
          position={[0, targetDepth + 0.004, 0]}
        >
          <lineBasicMaterial
            color={edgeColor}
            transparent
            opacity={isSelected || isCompareTarget ? 0.96 : isHovered ? 0.85 : 0.52}
          />
        </lineSegments>
      )}
    </group>
  );
}

export const StateMesh = memo(StateMeshImpl);
