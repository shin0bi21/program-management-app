import { useLayoutEffect, useRef, useState } from 'react';

/**
 * Tracks whether a clamped bio overflows its line limit and whether the reader expanded it.
 * Re-measures on resize so the toggle only appears while text is actually hidden.
 * @example const { bioRef, expanded, overflowing, toggle } = useBioClamp();
 */
export function useBioClamp() {
  const bioRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  useLayoutEffect(() => {
    const bio = bioRef.current;
    if (!bio || expanded) return;

    const measure = () => setOverflowing(bio.scrollHeight > bio.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(measure);
    observer.observe(bio);
    return () => observer.disconnect();
  }, [expanded]);

  return { bioRef, expanded, overflowing, toggle: () => setExpanded((open) => !open) };
}
