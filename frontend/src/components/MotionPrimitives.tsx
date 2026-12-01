import type { ReactNode } from 'react';
import { animate, motion, useMotionValue, type HTMLMotionProps } from 'framer-motion';
import { useMotionReduced } from '../motion-preferences';
import { motionTokens } from '../motion-tokens';

interface InteractiveCardProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  className?: string;
  elevated?: boolean;
}

export function InteractiveCard({
  children,
  className = '',
  elevated = false,
  style,
  onPointerMove,
  onPointerLeave,
  ...props
}: InteractiveCardProps) {
  const reducedMotion = useMotionReduced();
  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);

  return (
    <motion.div
      className={`stripe-card ${elevated ? 'stripe-card-elevated' : ''} ${className}`}
      style={{ ...style, rotateX, rotateY, transformPerspective: 900 }}
      whileHover={reducedMotion ? undefined : { y: -2 }}
      whileTap={reducedMotion ? undefined : { scale: 0.98 }}
      transition={{ duration: motionTokens.duration.micro, ease: motionTokens.ease.out }}
      onPointerMove={(event) => {
        if (!reducedMotion && event.pointerType === 'mouse') {
          const bounds = event.currentTarget.getBoundingClientRect();
          const x = (event.clientX - bounds.left) / bounds.width - 0.5;
          const y = (event.clientY - bounds.top) / bounds.height - 0.5;
          rotateX.set(-y * 6);
          rotateY.set(x * 6);
        }
        onPointerMove?.(event);
      }}
      onPointerLeave={(event) => {
        animate(rotateX, 0, { ...motionTokens.spring });
        animate(rotateY, 0, { ...motionTokens.spring });
        onPointerLeave?.(event);
      }}
      {...props}
    >
      {children}
    </motion.div>
  );
}

interface StripeChartTooltipProps {
  active?: boolean;
  payload?: Array<{ color?: string; fill?: string; stroke?: string; name?: string; value?: number | string }>;
  label?: string | number;
  valueFormatter?: (val: number) => string;
  unit?: string;
}

export function StripeChartTooltip({
  active,
  payload,
  label,
  valueFormatter = (v) => v.toLocaleString('en-IN'),
  unit = 'cases',
}: StripeChartTooltipProps) {
  if (!active || !payload || !payload.length) return null;

  return (
    <div className="stripe-chart-tooltip" role="tooltip">
      {label !== undefined && <div className="stripe-tooltip-header">{label}</div>}
      <div className="stripe-tooltip-body">
        {payload.map((item, idx) => {
          const color = item.color || item.fill || item.stroke || '#00FF41';
          const name = item.name || 'Value';
          const val = typeof item.value === 'number' ? valueFormatter(item.value) : item.value;
          return (
            <div key={idx} className="stripe-tooltip-row">
              <span className="stripe-tooltip-swatch" style={{ background: color }} />
              <span className="stripe-tooltip-name">{name}:</span>
              <strong className="stripe-tooltip-value tabular-num">
                {val} {unit && <span className="stripe-tooltip-unit">{unit}</span>}
              </strong>
            </div>
          );
        })}
      </div>
    </div>
  );
}
