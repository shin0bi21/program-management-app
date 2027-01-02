// Backend paths, pattern constants, and feature-layout validation shared by ESLint and scaffolds.
export const BACKEND_FEATURE_ROOT = 'backend/src/features';
export const DELETE_STATUS_CODE = 204;
export const LOCK_ROW_HELPER = 'lockRow';
export const INSERT_ROW_HELPER = 'insertRow';
export const UPDATE_ROW_HELPER = 'updateRow';
export const DELETE_ROW_HELPER = 'deleteRow';
export const REFERENCE_LABEL_HELPER = 'referenceLabel';

export const CAMEL_CASE = /^[a-z][a-zA-Z0-9]*$/;
export const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/;

export function isCamelCase(value: string): boolean {
  return CAMEL_CASE.test(value);
}

export function isPascalCase(value: string): boolean {
  return PASCAL_CASE.test(value);
}

const BACKEND_LAYER_SUFFIXES = {
  contracts: 'schemas',
  policies: 'policies',
  routes: 'routes',
  services: 'service',
} as const;

type BackendLayerFolder = keyof typeof BACKEND_LAYER_SUFFIXES;

const BACKEND_PRODUCT_AREAS = new Set(['admin', 'outreach', 'programming', 'settings', 'staff']);

/** Accepts `<area>/<feature>` for a known product area, or a standalone `<feature>`. @example isBackendFeaturePath(['staff', 'hours']) // true */
function isBackendFeaturePath(parts: string[]): boolean {
  return (parts.length === 1 || parts.length === 2)
    && BACKEND_PRODUCT_AREAS.has(parts[0]!) === (parts.length === 2)
    && parts.every(isCamelCase);
}

function isBackendLayer(folder: string): folder is BackendLayerFolder {
  return Object.hasOwn(BACKEND_LAYER_SUFFIXES, folder);
}

/**
 * Checks the owner directory and suffix of a backend module or colocated test.
 * Layout: `backend/src/features/<feature|area/feature>/<common|capability>/<contracts|policies|routes|services>/<name>.<suffix>.ts`
 * A standalone feature with a single part, such as `auth`, holds its layers directly instead of in `common/`.
 * @param path - Path relative to the repository root, under backend/src/features.
 * @returns A diagnostic when the module is outside the feature layout.
 * @example featureStructureViolation('backend/src/features/staff/hours/calendar/services/hoursCalendar.service.ts') // undefined
 */
export function featureStructureViolation(path: string): string | undefined {
  if (!path.startsWith(`${BACKEND_FEATURE_ROOT}/`)) {
    return `Place backend feature files under ${BACKEND_FEATURE_ROOT}/.`;
  }

  const parts = path.slice(BACKEND_FEATURE_ROOT.length + 1).split('/');
  const [folder, filename] = parts.slice(-2);
  const owner = parts.slice(0, -2);
  const inFeature = owner.length === 1 && isBackendFeaturePath(owner);
  const inCapability = isBackendFeaturePath(owner.slice(0, -1)) && isCamelCase(owner.at(-1)!);
  if (!folder || !filename || !(inFeature || inCapability) || !isBackendLayer(folder)) {
    return `Place feature modules under a capability (or common) in contracts/, policies/, routes/, or services/. The product areas are ${[...BACKEND_PRODUCT_AREAS].join(', ')}.`;
  }

  const [name] = filename.split('.');
  const expected = `${name}.${BACKEND_LAYER_SUFFIXES[folder]}`;
  if (!name || !isCamelCase(name) || (filename !== `${expected}.ts` && filename !== `${expected}.test.ts`)) {
    return `Use <name>.${BACKEND_LAYER_SUFFIXES[folder]}.ts or <name>.${BACKEND_LAYER_SUFFIXES[folder]}.test.ts in ${folder}/.`;
  }
  return undefined;
}
