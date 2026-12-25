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
 * Checks repository-relative segments for a frontend modal, table, calendar, or dashboard file.
 * @example frontendStructureViolation('frontend/src/pages/Staff/Hours/components/HoursTable/HoursTable.tsx') // undefined
 */
export function frontendStructureViolation(path: string): string | undefined {
  const parts = path.split('/');
  const filename = parts.at(-1);
  if (!filename || parts.slice(0, 3).join('/') !== FRONTEND_PAGES_ROOT && parts.slice(0, 4).join('/') !== FRONTEND_FEATURES_ROOT) {
    return undefined;
  }

  const hookMatch = /^use([A-Z]\w*Modal)\.tsx?$/.exec(filename);
  if (hookMatch && parts.at(-2) === 'hooks') {
    const ownerParts = modalOwnerParts(parts.slice(0, -2), hookMatch[1]);
    if (!isPageModalOwner(ownerParts) && !isFeatureModalOwner(ownerParts)) {
      return 'Place form modal hooks in hooks/ beside their modal under a page components or common-feature owner (npm run scaffold:frontend -- modal <owner-path> <NameModal>).';
    }
    return undefined;
  }

  const modalMatch = /^([A-Z]\w*Modal)\.tsx$/.exec(filename);
  if (modalMatch) {
    const ownerParts = modalOwnerParts(parts.slice(0, -1), modalMatch[1]);
    if (!isPageModalOwner(ownerParts) && !isFeatureModalOwner(ownerParts)) {
      return 'Place modals under a page components or common-feature owner (npm run scaffold:frontend -- modal <owner-path> <NameModal>).';
    }
    return undefined;
  }

  const tableMatch = /^([A-Z]\w*Table)\.tsx$/.exec(filename);
  if (tableMatch && parts.slice(0, 3).join('/') === FRONTEND_PAGES_ROOT) {
    const ownerParts = componentOwnerParts(parts.slice(0, -1), tableMatch[1]);
    if (!isDirectPageComponentsOwner(ownerParts)) {
      return 'Place tables under a page components directory (npm run scaffold:frontend -- table <owner-path> <NameTable>).';
    }
    return undefined;
  }

  const calendarMatch = /^([A-Z]\w*Calendar)\.tsx$/.exec(filename);
  if (calendarMatch && parts.slice(0, 3).join('/') === FRONTEND_PAGES_ROOT) {
    const ownerParts = componentOwnerParts(parts.slice(0, -1), calendarMatch[1]);
    if (!isDirectPageComponentsOwner(ownerParts)) {
      return 'Place calendars under a page components directory (npm run scaffold:frontend -- calendar <owner-path> <NameCalendar>).';
    }
    return undefined;
  }

  const dashboardMatch = /^([A-Z]\w*Dashboard)\.tsx$/.exec(filename);
  if (dashboardMatch && parts.slice(0, 3).join('/') === FRONTEND_PAGES_ROOT) {
    const ownerParts = componentOwnerParts(parts.slice(0, -1), dashboardMatch[1]);
    if (!isDashboardOwner(ownerParts)) {
      return 'Place dashboards under a page components or PascalCase dashboard directory (npm run scaffold:frontend -- dashboard <owner-path> <NameDashboard>).';
    }
  }

  return undefined;
}

/** Strips a matching component directory name so checks run against the owning parent directory. @example componentOwnerParts(['a', 'components', 'HourTable'], 'HourTable') // ['a', 'components'] */
function componentOwnerParts(directoryParts: string[], componentName: string): string[] {
  return directoryParts.at(-1) === componentName ? directoryParts.slice(0, -1) : directoryParts;
}

/** Strips a matching modal directory name before validating modal ownership. @example modalOwnerParts(['frontend', 'src', 'common', 'features', 'SchoolModal'], 'SchoolModal') // ['frontend', 'src', 'common', 'features'] */
function modalOwnerParts(directoryParts: string[], modalName: string): string[] {
  return componentOwnerParts(directoryParts, modalName);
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
