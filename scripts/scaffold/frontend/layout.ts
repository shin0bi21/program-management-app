// Frontend names and directories shared by scaffold presets and ESLint boundary rules.
export const FRONTEND_PAGES_ROOT = 'frontend/src/pages';
export const FRONTEND_FEATURES_ROOT = 'frontend/src/common/features';
export const FRONTEND_COMPONENTS_ROOT = 'frontend/src/common/components';

const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/;

/** Checks a component or page name. @example isPascalCase('StaffHours') // true */
export function isPascalCase(name: string): boolean {
  return PASCAL_CASE.test(name);
}

/**
 * Checks repository-relative segments for a root or route-family page components directory.
 * @example isDirectPageComponentsOwner('frontend/src/pages/Staff/Hours/components'.split('/')) // true
 */
export function isDirectPageComponentsOwner(parts: string[]): boolean {
  // 1. Separate page segments from the components directory.
  const pageParts = parts.slice(3, -1);
  // 2. Accept only root pages or one route family with PascalCase names.
  return parts.slice(0, 3).join('/') === FRONTEND_PAGES_ROOT
    && parts.at(-1) === 'components'
    && (pageParts.length === 1 || pageParts.length === 2)
    && isPascalCasePath(pageParts);
}

/**
 * Checks repository-relative segments for a page components owner or a direct PascalCase dashboard folder beneath it.
 * @example isDashboardOwner('frontend/src/pages/Programming/Sessions/components/SessionDashboard'.split('/')) // true
 */
export function isDashboardOwner(parts: string[]): boolean {
  if (isDirectPageComponentsOwner(parts)) return true;

  // Accept one PascalCase dashboard folder (e.g. SessionDashboard) directly inside a page components directory.
  const folderName = parts.at(-1);
  return Boolean(folderName && isPascalCase(folderName)) && isDirectPageComponentsOwner(parts.slice(0, -1));
}

/**
 * Accepts path segments containing only PascalCase names; an empty list is valid.
 * @example isPascalCasePath(['Staff', 'Schedules']) // true
 */
function isPascalCasePath(parts: string[]): boolean {
  return parts.every(part => isPascalCase(part));
}

/**
 * Checks page modal ownership, allowing PascalCase nested components beneath a page or family-common owner.
 * @example isPageModalOwner('frontend/src/pages/Staff/Hours/components/HourTable'.split('/')) // true
 */
export function isPageModalOwner(parts: string[]): boolean {
  // 1. Restrict modal ownership to a page components subtree.
  if (parts.slice(0, 3).join('/') !== FRONTEND_PAGES_ROOT) return false;

  const ownerParts = parts.slice(3);
  const componentsIndex = ownerParts.indexOf('components');
  if (componentsIndex < 1) return false;

  // 2. Validate the page path and every nested component owner.
  const pageParts = ownerParts.slice(0, componentsIndex);
  const nestedOwners = ownerParts.slice(componentsIndex + 1);
  return isModalPagePath(pageParts) && isPascalCasePath(nestedOwners);
}

/**
 * Accepts a root page or a route-family page/common pair for modal ownership.
 * @example isModalPagePath(['Staff', 'common']) // true
 */
function isModalPagePath(parts: string[]): boolean {
  // 1. Accept a root page or reject unsupported route-family depth.
  if (parts.length === 1) return isPascalCasePath(parts);
  if (parts.length !== 2 || !isPascalCase(parts[0])) return false;

  // 2. Allow either family-common ownership or a named child page.
  return parts[1] === 'common' || isPascalCase(parts[1]);
}

/**
 * Checks common-feature modal ownership, allowing the shared root or nested feature components.
 * @example isFeatureModalOwner('frontend/src/common/features'.split('/')) // true
 */
export function isFeatureModalOwner(parts: string[]): boolean {
  // 1. Accept the common-features root or a subtree beneath it.
  if (parts.slice(0, 4).join('/') !== FRONTEND_FEATURES_ROOT) return false;

  if (parts.length === 4) return true;

  // 2. Require a feature components directory with valid nested owner names.
  const [feature, components, ...nestedOwners] = parts.slice(4);
  return Boolean(feature) && components === 'components' && isPascalCasePath(nestedOwners);
}
