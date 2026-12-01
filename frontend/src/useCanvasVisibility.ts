import { useEffect, useRef, useState } from 'react';

export function useCanvasVisibility<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    let intersects = true;
    const update = () => setVisible(intersects && document.visibilityState === 'visible');
    const observer = typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(([entry]) => {
          intersects = entry.isIntersecting;
          update();
        }, { threshold: 0.01 });
    observer?.observe(element);
    document.addEventListener('visibilitychange', update);
    update();

    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  return { ref, visible };
}
