export const HOMEPAGE_SECTIONS = [
  { id: 'home', path: '/', label: 'Home', showInNav: false },
  { id: 'programming', path: '/programming', label: 'Programming', showInNav: true },
  { id: 'signup', path: '/sign-up', label: 'Sign Up', showInNav: true },
  { id: 'about', path: '/about', label: 'Organizational History', showInNav: true },
  { id: 'team', path: '/team', label: 'Staff', showInNav: true },
  { id: 'partners', path: '/partners', label: 'Partners', showInNav: true },
] as const;

export type HomepageSection = typeof HOMEPAGE_SECTIONS[number];

export const HOMEPAGE_ROUTE_PATHS = HOMEPAGE_SECTIONS.map((section) => section.path);
export const HOMEPAGE_NAV_SECTIONS = HOMEPAGE_SECTIONS.filter((section) => section.showInNav);

/**
 * Removes trailing slashes so section routes match with or without them; the root path stays '/'.
 * @example normalizePathname('/team/') // '/team'
 */
function normalizePathname(pathname: string): string {
  if (pathname === '/') return pathname;
  return pathname.replace(/\/+$/, '');
}

/**
 * Finds the homepage section that owns a route path.
 * @param pathname - Browser path, with or without a trailing slash.
 * @example getHomepageSectionByPath('/team/') // the Staff section; '/login' returns undefined
 */
export function getHomepageSectionByPath(pathname: string): HomepageSection | undefined {
  const normalizedPathname = normalizePathname(pathname);
  return HOMEPAGE_SECTIONS.find((section) => section.path === normalizedPathname);
}

/**
 * Finds the route path for a homepage section's DOM id.
 * @example getHomepagePathBySectionId('signup') // '/sign-up'; an unknown id returns undefined
 */
export function getHomepagePathBySectionId(sectionId: string): HomepageSection['path'] | undefined {
  return HOMEPAGE_SECTIONS.find((section) => section.id === sectionId)?.path;
}
