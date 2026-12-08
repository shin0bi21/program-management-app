import { useEffect, useState } from 'react';

/**
 * Reports whether the page has scrolled more than 60px, so the top bar can switch to its scrolled style.
 * @example usePublicTopBarScroll() // false at the top of the page, true after scrolling past 60px
 */
export default function usePublicTopBarScroll(): boolean {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const updateScrolled = () => setScrolled(window.scrollY > 60);
    window.addEventListener('scroll', updateScrolled, { passive: true });

    return () => window.removeEventListener('scroll', updateScrolled);
  }, []);

  return scrolled;
}
