import React from 'react';

interface IndiaPrismMarkProps {
  size?: number;
  className?: string;
  dark?: boolean;
}

/**
 * Geometric FraudLens emblem in institutional emerald (#10B981) and ocean cyan (#38BDF8).
 * Exported as both FraudLensMark and IndiaPrismMark for backwards compatibility.
 */
export function FraudLensMark({ size = 24, className = '' }: IndiaPrismMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`fraudlens-brand-mark ${className}`}
      aria-hidden="true"
    >
      <path
        d="M5 6H21L16 14H27L11 26L15 17H5L5 6Z"
        fill="#10B981"
        stroke="#10B981"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M16 14L27 14L19 20"
        stroke="#38BDF8"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.85"
      />
    </svg>
  );
}

export const IndiaPrismMark = FraudLensMark;
