import {
  AnimatePresence,
  motion,
  type HTMLMotionProps,
} from 'framer-motion';
import {
  forwardRef,
  useState,
  type ReactNode,
} from 'react';
import { Check, LoaderCircle } from 'lucide-react';
import { motionTokens } from '../motion-tokens';

type ButtonStatus = 'idle' | 'loading' | 'success';

interface MotionButtonProps extends HTMLMotionProps<'button'> {
  status?: ButtonStatus;
  loadingLabel?: string;
  successLabel?: string;
}

export const MotionButton = forwardRef<HTMLButtonElement, MotionButtonProps>(
  function MotionButton(
    {
      children,
      className = '',
      status = 'idle',
      loadingLabel = 'Working…',
      successLabel = 'Done',
      onPointerDown,
      ...props
    },
    ref,
  ) {
    const [ripple, setRipple] = useState<{ x: number; y: number; key: number } | null>(null);

    return (
      <motion.button
        ref={ref}
        className={`motion-control ${className}`}
        whileHover={props.disabled ? undefined : { y: -2 }}
        whileTap={props.disabled ? undefined : { scale: 0.96 }}
        transition={{ duration: motionTokens.duration.micro, ease: motionTokens.ease.out }}
        aria-busy={status === 'loading' || undefined}
        onPointerDown={(event) => {
          if (event.button === 0) {
            const rect = event.currentTarget.getBoundingClientRect();
            setRipple({ x: event.clientX - rect.left, y: event.clientY - rect.top, key: Date.now() });
          }
          onPointerDown?.(event);
        }}
        {...props}
      >
        <span className="motion-control-surface" aria-hidden="true" />
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={status}
            className="motion-control-content"
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: motionTokens.duration.micro, ease: motionTokens.ease.out }}
          >
            {status === 'loading'
              ? <><LoaderCircle className="motion-button-loader" size={16} aria-hidden="true" />{loadingLabel}</>
              : status === 'success'
                ? <><Check size={16} aria-hidden="true" />{successLabel}</>
                : children}
          </motion.span>
        </AnimatePresence>
        <AnimatePresence>
          {ripple && (
            <motion.span
              key={ripple.key}
              className="motion-control-ripple"
              style={{ left: ripple.x, top: ripple.y }}
              initial={{ scale: 0, opacity: 0.24 }}
              animate={{ scale: 4, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.42, ease: motionTokens.ease.out }}
              onAnimationComplete={() => {
                setRipple((current) => current?.key === ripple.key ? null : current);
              }}
              aria-hidden="true"
            />
          )}
        </AnimatePresence>
      </motion.button>
    );
  },
);

export interface MotionTabOption<T extends string | number> {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
}

export function MotionTabs<T extends string | number>({
  value,
  options,
  onChange,
  label,
  className = '',
  tabClassName = '',
  indicatorClassName = '',
}: {
  value: T;
  options: MotionTabOption<T>[];
  onChange: (value: T) => void;
  label: string;
  className?: string;
  tabClassName?: string;
  indicatorClassName?: string;
}) {
  return (
    <div className={`motion-tabs ${className}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`motion-tab ${tabClassName} ${value === option.value ? 'active' : ''}`}
          aria-pressed={value === option.value}
          aria-label={option.ariaLabel}
          onClick={() => onChange(option.value)}
        >
          {value === option.value && (
            <motion.span
              className={`motion-tab-indicator ${indicatorClassName}`}
              layoutId={`motion-tabs-${className || label}`}
              transition={motionTokens.spring}
              aria-hidden="true"
            />
          )}
          <span className="motion-tab-label">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

export function MotionMenu({
  open,
  children,
  className = '',
}: {
  open: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className={className}
          initial={{ opacity: 0, scale: 0.97, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: -4 }}
          transition={{ duration: motionTokens.duration.micro, ease: motionTokens.ease.out }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function MotionSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  formatValue = (current) => String(current),
  className = '',
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  formatValue?: (value: number) => string;
  className?: string;
}) {
  const range = max - min || 1;
  const position = Math.min(100, Math.max(0, ((value - min) / range) * 100));

  return (
    <label className={`motion-slider ${className}`}>
      <span className="motion-slider-heading">
        <span>{label}</span>
        <output>{formatValue(value)}</output>
      </span>
      <span className="motion-slider-track">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <span className="motion-slider-value" style={{ left: `${position}%` }} aria-hidden="true">
          {formatValue(value)}
        </span>
      </span>
    </label>
  );
}
