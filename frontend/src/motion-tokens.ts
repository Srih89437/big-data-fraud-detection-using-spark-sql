export const motionTokens = {
  duration: {
    micro: 0.16,
    panel: 0.36,
    count: 0.85,
    camera: 1.1,
  },
  ease: {
    out: [0.22, 1, 0.36, 1] as const,
    standard: [0.2, 0.8, 0.2, 1] as const,
  },
  spring: {
    type: 'spring' as const,
    stiffness: 480,
    damping: 36,
  },
  stagger: 0.06,
} as const;

export function applyMotionTokens() {
  const root = document.documentElement;
  root.style.setProperty('--motion-micro', `${motionTokens.duration.micro * 1000}ms`);
  root.style.setProperty('--motion-panel', `${motionTokens.duration.panel * 1000}ms`);
  root.style.setProperty('--motion-ease-out', 'cubic-bezier(0.22, 1, 0.36, 1)');
  root.style.setProperty('--motion-spring-stiffness', String(motionTokens.spring.stiffness));
  root.style.setProperty('--motion-spring-damping', String(motionTokens.spring.damping));
}
