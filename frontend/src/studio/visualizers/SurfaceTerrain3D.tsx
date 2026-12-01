import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { VisibleCanvas } from '../../VisibleCanvas';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { QueryResult } from '../types';

interface SurfaceTerrain3DProps {
  data: QueryResult;
  heightScale?: number;
  dark?: boolean;
}

export function SurfaceTerrain3D({ data, heightScale = 1.0, dark = true }: SurfaceTerrain3DProps) {
  const records = data.points || (data as any).records || [];
  const meta = data.meta || (data as any).metadata || {};
  const yCol = meta.y_col || 'val';
  const maxVal = meta.max_val || 1;
  const controlsRef = useRef<OrbitControlsImpl>(null);

  const validCount = records.length;
  const gridCols = Math.max(2, Math.min(20, Math.ceil(Math.sqrt(Math.max(validCount, 4)))));
  const gridRows = Math.max(2, Math.min(20, Math.ceil(Math.max(validCount, 4) / gridCols)));

  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(8, 8, gridCols - 1, gridRows - 1);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      // Strictly map each vertex index to an existing dataset record (zero synthetic sine waves)
      const rec = i < validCount ? records[i] : null;
      const val = rec ? Number((rec as any)?.y_val ?? rec?.[yCol] ?? 0) : 0;
      const norm = rec && maxVal > 0 ? Math.min(1, Math.max(0, val / maxVal)) : 0;
      const elevation = norm * 2.6 * heightScale;
      pos.setY(i, elevation);

      const t = Math.min(1, Math.max(0, norm));
      const c = !rec
        ? new THREE.Color('#1E293B')
        : t < 0.5
          ? new THREE.Color('#0284C7').lerp(new THREE.Color('#0D9488'), t * 2)
          : new THREE.Color('#0D9488').lerp(new THREE.Color('#D97706'), (t - 0.5) * 2);

      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [records, validCount, gridCols, gridRows, yCol, maxVal, heightScale]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  if (validCount < 2) {
    return (
      <div className="studio-chart-error" role="status">
        <strong>Surface grid requires at least 2 aggregated points.</strong>
        <p>Select X and Y columns with multiple grouped values.</p>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <VisibleCanvas shadows camera={{ position: [8, 6, 8], fov: 40 }}>
        <ambientLight intensity={dark ? 0.65 : 0.85} />
        <directionalLight position={[10, 15, 10]} intensity={1.4} castShadow />

        <mesh geometry={geometry} receiveShadow castShadow>
          <meshStandardMaterial
            vertexColors
            roughness={0.5}
            metalness={0.1}
            flatShading
            side={THREE.DoubleSide}
          />
        </mesh>

        <mesh geometry={geometry} position={[0, 0.004, 0]}>
          <meshBasicMaterial wireframe color="#94A3B8" transparent opacity={0.22} />
        </mesh>

        <OrbitControls
          ref={controlsRef}
          makeDefault
          minDistance={3}
          maxDistance={25}
          maxPolarAngle={Math.PI / 2 - 0.05}
        />
      </VisibleCanvas>
    </div>
  );
}
