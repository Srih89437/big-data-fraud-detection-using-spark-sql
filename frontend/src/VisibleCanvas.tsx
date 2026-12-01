import { Canvas, type CanvasProps } from '@react-three/fiber';
import { useCanvasVisibility } from './useCanvasVisibility';
import { useMotionReduced } from './motion-preferences';

export function VisibleCanvas(props: CanvasProps) {
  const { ref, visible } = useCanvasVisibility<HTMLDivElement>();
  const { children, ...canvasProps } = props;

  return (
    <div ref={ref} className="visible-canvas-stage">
      <Canvas
        dpr={props.dpr ?? [1, 1.5]}
        {...canvasProps}
        frameloop={visible ? 'always' : 'never'}
      >
        {children}
      </Canvas>
    </div>
  );
}
