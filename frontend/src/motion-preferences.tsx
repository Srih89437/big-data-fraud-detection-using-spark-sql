import { createContext, useContext, type ReactNode } from 'react';

const MotionPreferenceContext = createContext(false);

export function MotionPreferenceProvider({
  reducedMotion,
  children,
}: {
  reducedMotion: boolean;
  children: ReactNode;
}) {
  return (
    <MotionPreferenceContext.Provider value={reducedMotion}>
      {children}
    </MotionPreferenceContext.Provider>
  );
}

export function useMotionReduced() {
  return useContext(MotionPreferenceContext);
}
