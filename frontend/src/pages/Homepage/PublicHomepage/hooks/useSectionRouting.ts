import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  HOMEPAGE_SECTIONS,
  getHomepagePathBySectionId,
  getHomepageSectionByPath,
} from '../utils/homepageSections';

interface UseSectionRoutingOptions {
  disabled?: boolean;
}

/**
 * Smoothly scrolls a homepage section to just below the sticky public top bar.
 * @param sectionId - DOM id of a homepage section; an id missing from the page does nothing.
 * @example scrollToHomepageSection('signup') // signup heading settles under the top bar
 */
export function scrollToHomepageSection(sectionId: string): void {
  const el = document.getElementById(sectionId);
  if (!el) return;

  const topBarHeight = document.querySelector<HTMLElement>('.public-topbar')?.offsetHeight ?? 0;
  const top = el.getBoundingClientRect().top + window.scrollY - topBarHeight;
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

/**
 * Keeps the URL and the visible homepage section in sync: a section route scrolls to its section,
 * and scrolling replaces the URL with the section crossing 25% of the viewport below the top bar.
 * @param options.disabled - Pauses both directions while section content is still loading.
 * @example useSectionRouting({ disabled: loading }) // /team scrolls to Staff once content renders
 */
export function useSectionRouting({ disabled = false }: UseSectionRoutingOptions = {}): void {
  const location = useLocation();
  const navigate = useNavigate();
  const routeScrollInProgress = useRef(false);
  const routeScrollTargetId = useRef<string | null>(null);
  const observedPathRef = useRef<string | null>(null);

  useLayoutEffect(() => {
    if (disabled) return;

    if (observedPathRef.current === location.pathname) {
      observedPathRef.current = null;
      return;
    }

    const section = getHomepageSectionByPath(location.pathname);
    if (!section) return;
    if (section.id === 'home' && window.scrollY <= 0) return;

    routeScrollInProgress.current = true;
    routeScrollTargetId.current = section.id;

    const frameId = window.requestAnimationFrame(() => {
      scrollToHomepageSection(section.id);
    });
    const timeoutId = window.setTimeout(() => {
      routeScrollInProgress.current = false;
      routeScrollTargetId.current = null;
    }, 2000);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
      routeScrollInProgress.current = false;
      routeScrollTargetId.current = null;
    };
  }, [disabled, location.pathname]);

  // Layout cleanup stops URL updates when Suspense hides the homepage for a lazy route.
  useLayoutEffect(() => {
    if (disabled) return;

    const sectionElements = HOMEPAGE_SECTIONS
      .map((section) => document.getElementById(section.id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (!sectionElements.length) return;

    let frameId: number | null = null;
    const updateActiveSection = () => {
      frameId = null;
      const topBarHeight = document.querySelector<HTMLElement>('.public-topbar')?.offsetHeight ?? 0;
      const anchorY = topBarHeight + window.innerHeight * 0.25;
      let activeSection = sectionElements[0];

      for (const section of sectionElements) {
        if (section.getBoundingClientRect().top > anchorY) break;
        activeSection = section;
      }

      if (routeScrollInProgress.current) {
        if (activeSection.id !== routeScrollTargetId.current) return;
        routeScrollInProgress.current = false;
        routeScrollTargetId.current = null;
      }

      const nextPath = getHomepagePathBySectionId(activeSection.id);
      if (!nextPath || location.pathname === nextPath) return;

      observedPathRef.current = nextPath;
      navigate(`${nextPath}${location.search}`, { replace: true, preventScrollReset: true });
    };

    const scheduleUpdate = () => {
      if (frameId !== null) return;
      frameId = window.requestAnimationFrame(updateActiveSection);
    };

    scheduleUpdate();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);

    return () => {
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [disabled, location.pathname, location.search, navigate]);
}
