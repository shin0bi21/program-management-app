export const BACKEND_FEATURE_ROOT = 'backend/src/features';

const layerSuffixes = {
  contracts: 'schemas',
  policies: 'policies',
  routes: 'routes',
  services: 'service',
} as const;

const productAreas = new Set(['admin', 'outreach', 'programming', 'settings', 'staff']);
export const camelCase = /^[a-z][a-zA-Z0-9]*$/;

/**
 * Prints paths for shared code and the requested backend capabilities.
 * @param feature - Feature path relative to backend/src/features.
 * @param capabilities - Capability names to plan alongside common.
 * @returns File paths, or undefined when a path or capability name is invalid.
 * @example renderFeatureStructure('staff/schedules', ['calendar'])
 */
export function renderFeatureStructure(feature: string, capabilities: string[]): string | undefined {
  if (!isFeaturePath(feature.split('/')) || !capabilities.every(name => camelCase.test(name))) return;

  const featureName = feature.split('/').at(-1)!;
  const owners = new Set(['common', ...capabilities]);
  const paths = [];
  for (const owner of owners) {
    const shared = owner === 'common';
    const name = shared ? featureName : `${featureName}${owner[0].toUpperCase()}${owner.slice(1)}`;
    for (const [folder, suffix] of Object.entries(layerSuffixes)) {
      if (folder === 'policies' && !shared) continue;
      paths.push(`${BACKEND_FEATURE_ROOT}/${feature}/${owner}/${folder}/${name}.${suffix}.ts`);
    }
  }
  return `${paths.join('\n')}\n`;
}

/**
 * Checks the owner directory and the suffix of a backend module or colocated test.
 * @param path - Path relative to the repository root, under backend/src/features.
 * @returns A diagnostic when the module is outside the feature layout.
 * @example featureStructureViolation('backend/src/features/staff/hours/calendar/services/hoursCalendar.service.ts') // undefined
 */
export function featureStructureViolation(path: string): string | undefined {
  const parts = path.slice(BACKEND_FEATURE_ROOT.length + 1).split('/');
  const [capability, folder, filename] = parts.slice(-3);
  if (!isFeaturePath(parts.slice(0, -3)) || !camelCase.test(capability) || !isLayer(folder)) {
    return 'Place feature modules under a capability (or common) in contracts/, policies/, routes/, or services/.';
  }

  const [name] = filename.split('.');
  const expected = `${name}.${layerSuffixes[folder]}`;
  if (!camelCase.test(name) || (filename !== `${expected}.ts` && filename !== `${expected}.test.ts`)) {
    return `Use <name>.${layerSuffixes[folder]}.ts or <name>.${layerSuffixes[folder]}.test.ts in ${folder}/.`;
  }
}

/** Checks a root or product-area feature path. @example isFeaturePath(['staff', 'hours']) // true */
function isFeaturePath(parts: string[]): boolean {
  return (parts.length === 2 || (parts.length === 1 && !productAreas.has(parts[0])))
    && parts.every(part => camelCase.test(part));
}

/** Checks a feature layer folder name. @example isLayer('services') // true */
function isLayer(folder: string): folder is keyof typeof layerSuffixes {
  return Object.hasOwn(layerSuffixes, folder);
}
