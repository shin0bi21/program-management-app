/**
 * Single source of truth for frontend paths, patterns, and folder-layout rules (shared by ESLint and scaffolds).
 *
 * Folder layout:
 * - Pages:      frontend/src/pages/<Page>/ or <RouteFamily>/<Page|common>/ (PascalCase)
 * - Features:   frontend/src/common/features/<FeatureName>/
 * - Components: frontend/src/common/components/<ComponentName>/
 * - APIs:       <owner>/api/<camelName>.api.ts (under auth/, pages/, or common/features/)
 * - Widgets:    *Table, *Calendar, *Dashboard, *Modal each own <Name>/<Name>.tsx
 * - Modal hook: <NameModal>/hooks/use<NameModal>.ts
 */
import { isPascalCase } from './backend.ts';

export const FRONTEND_PAGES_ROOT = 'frontend/src/pages';
export const FRONTEND_FEATURES_ROOT = 'frontend/src/common/features';
export const FRONTEND_COMPONENTS_ROOT = 'frontend/src/common/components';

export const FORM_MODAL_BINDING = 'form';
export const FORM_MODAL_PROPS_PARAM = 'props';
export const FORM_MODAL_DATA_PROP = 'data';
export const FORM_MODAL_HOOK_FILE = /\/hooks\/use[A-Z]\w*Modal\.tsx?$/;
export const FORM_MODAL_VIEW_FILE = /\/([A-Z]\w*Modal)\.tsx$/;
export const MODAL_SCAFFOLD_COMMAND = 'npm run scaffold:frontend -- modal <owner-path> <NameModal>';

export const FRONTEND_API_FILE = /^frontend\/src\/(.+)\.api(\.(?:test|spec))?\.tsx?$/;
export const FRONTEND_API_ADAPTER = /^frontend\/src\/(?:auth|(?:common\/features|pages)\/(?!.*\/(?:hooks|utils)\/).+)\/api\/[a-z][A-Za-z0-9]*\.api\.ts$/;
const FRONTEND_API_TEST = /^frontend\/src\/(?:auth|(?:common\/features|pages)\/(?!.*\/(?:hooks|utils)\/).+)\/api\/[a-z][A-Za-z0-9]*\.api\.(?:test|spec)\.ts$/;
const TEST_OR_STORY_SUFFIX = /\.(?:test|spec|story)\.tsx?$/;
const PAGE_ROOT_DIRS = new Set(['api', 'components', 'hooks', 'utils']);

/**
 * Checks repository-relative paths against the universal frontend folder layout above.
 * @example frontendStructureViolation('frontend/src/pages/Staff/Hours/components/HoursTable/HoursTable.tsx') // undefined
 */
export function frontendStructureViolation(path: string): string | undefined {
  const apiMatch = FRONTEND_API_FILE.exec(path);
  if (apiMatch) {
    const valid = apiMatch[2] ? FRONTEND_API_TEST.test(path) : FRONTEND_API_ADAPTER.test(path);
    if (!valid) {
      return 'Place API adapters and their tests as <camelName>.api.ts inside a colocated api/ directory under auth/, pages/, or common/features/.';
    }
  }

  const parts = path.split('/');
  const filename = parts.at(-1);
  const inPages = parts.slice(0, 3).join('/') === FRONTEND_PAGES_ROOT;
  const inFeatures = parts.slice(0, 4).join('/') === FRONTEND_FEATURES_ROOT;
  if (!filename || (!inPages && !inFeatures)) return undefined;

  if (inPages && !isValidPageEntry(parts.slice(3))) {
    return 'Place page files under frontend/src/pages/<Page>/ or frontend/src/pages/<RouteFamily>/<Page|common>/ in PascalCase.';
  }
  if (inFeatures && (!parts[4] || !/^[A-Za-z][A-Za-z0-9]*$/.test(parts[4]))) {
    return 'Place shared features under frontend/src/common/features/<FeatureName>/.';
  }
  if (TEST_OR_STORY_SUFFIX.test(filename)) return undefined;

  // Form modal hooks (`use<Name>Modal`) belong inside `<NameModal>/hooks/`.
  const modalHook = /^use([A-Z]\w*Modal)\.tsx?$/.exec(filename);
  if (modalHook) {
    const valid = parts.at(-2) === 'hooks' && parts.at(-3) === modalHook[1] && isWidgetOwner(parts.slice(0, -3), 'modal');
    return valid ? undefined : `Place form modal hooks in <NameModal>/hooks/ beside their modal (${MODAL_SCAFFOLD_COMMAND}).`;
  }

  // Widgets (*Modal, *Table, *Calendar, *Dashboard) each own a dedicated <Name>/<Name>.tsx directory.
  const widgetMatch = /^([A-Z]\w*(Modal|Table|Calendar|Dashboard))\.tsx$/.exec(filename);
  if (!widgetMatch) return undefined;

  const [, widgetName, kind] = widgetMatch;
  const parentFolder = parts.at(-2);
  const ownerParts = parts.slice(0, -2);
  const lowerKind = kind!.toLowerCase() as 'modal' | 'table' | 'calendar' | 'dashboard';
  if (parentFolder !== widgetName || !isWidgetOwner(ownerParts, lowerKind)) {
    return `Place ${lowerKind}s in their own <Name${kind}>/ directory (npm run scaffold:frontend -- ${lowerKind} <owner-path> <Name${kind}>).`;
  }

  return undefined;
}

function isValidPageEntry(parts: string[]): boolean {
  const isAllowedLeaf = (owner: string, entry: string | undefined): boolean => {
    if (!entry) return false;
    if (PAGE_ROOT_DIRS.has(entry) || entry === 'types.ts') return true;
    if (owner === 'common') return entry.endsWith('.ts') || entry.endsWith('.tsx');
    return entry === `${owner}.tsx` || entry === `${owner}.css` || new RegExp(`^${owner}\\.(?:test|spec|story)\\.tsx?$`).test(entry);
  };

  const [first, second, third] = parts;
  if (!first || !isPascalCase(first)) return false;
  if (isAllowedLeaf(first, second)) return true;
  if (!second || (second !== 'common' && !isPascalCase(second))) return false;
  return isAllowedLeaf(second, third);
}

// Validates the parent directory above <NameWidget>/ for pages and shared features.
function isWidgetOwner(parts: string[], kind: 'modal' | 'table' | 'calendar' | 'dashboard'): boolean {
  const inPages = parts.slice(0, 3).join('/') === FRONTEND_PAGES_ROOT;
  const inFeatures = parts.slice(0, 4).join('/') === FRONTEND_FEATURES_ROOT;

  if (inPages) {
    const rest = parts.slice(3);
    const compIdx = rest.indexOf('components');
    if (compIdx < 1 || compIdx > 2) return false;
    const pageParts = rest.slice(0, compIdx);
    const validPage = pageParts.length === 1
      ? isPascalCase(pageParts[0]!)
      : isPascalCase(pageParts[0]!) && (pageParts[1] === 'common' ? kind === 'modal' : isPascalCase(pageParts[1]!));
    if (!validPage) return false;

    const nested = rest.slice(compIdx + 1);
    if (kind === 'table' || kind === 'calendar') return nested.length === 0;
    if (kind === 'dashboard') return nested.length <= 1 && nested.every(isPascalCase);
    return nested.every(isPascalCase);
  }

  if (inFeatures && (kind === 'modal' || kind === 'dashboard')) {
    if (parts.length === 4) return true;
    const [feature, components, ...nested] = parts.slice(4);
    return Boolean(feature) && components === 'components' && nested.every(isPascalCase);
  }

  return false;
}
