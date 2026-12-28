// Plans a page route stub and page hook stubs that point at the Tasks page as their live reference.
import { join } from 'node:path';
import { FRONTEND_PAGES_ROOT } from '../../architecture/frontend.ts';
import { createEmptyPlan, toPascalCase, type ScaffoldPlan } from '../shared/workspace.ts';
import type { ScaffoldContext } from './context.ts';

const REFERENCE_PAGE = 'frontend/src/pages/Staff/Tasks';

/** Each page hook's folder under hooks/, name suffix, summary, and live reference. */
const PAGE_HOOKS = {
  preferences: { folder: 'preferences', suffix: 'Preferences', summary: 'Restores saved search, filter, and table preferences.' },
  actions: { folder: 'actions', suffix: 'Actions', summary: 'Runs save and delete workflows and updates loaded rows.' },
  selection: { folder: 'selection', suffix: 'Selection', summary: 'Keeps the selected record across table and view updates.' },
  referenceData: { folder: 'data', suffix: 'ReferenceData', summary: 'Loads the shared reference data the page needs.' },
} as const;

/**
 * Plans `<Page>.tsx` and any `--with` page hooks.
 * @example pagePlan(context, 'Admin/Budgets', 'Budget', ['preferences', 'actions'])
 */
export function pagePlan(
  context: ScaffoldContext,
  pagePath: string,
  domainName?: string,
  withHooks: string[] = [],
  backendPath?: string,
): ScaffoldPlan {
  const parts = pageParts(context, pagePath);
  const name = parts.at(-1)!;
  const componentPath = join(context.workspace.repoRoot, FRONTEND_PAGES_ROOT, ...parts, `${name}.tsx`);
  const plan = withHooks.length > 0
    ? pageHooksPlan(context, pagePath, withHooks, domainName, backendPath)
    : createEmptyPlan();

  plan.set(componentPath, context.stub(componentPath, {
    name,
    summary: `Coordinates the ${name} route: preferences, views, and actions.`,
    reference: `${REFERENCE_PAGE}/Tasks.tsx`,
  }));
  return plan;
}

/**
 * Plans page hooks under `pages/<PagePath>/hooks/<folder>/`, named from the page's backend contract.
 * @example pageHooksPlan(context, 'Admin/Budgets', ['preferences'], 'Budget')
 */
export function pageHooksPlan(
  context: ScaffoldContext,
  pagePath: string,
  hookKinds: string[],
  domainName?: string,
  backendPath?: string,
): ScaffoldPlan {
  const parts = pageParts(context, pagePath);
  const unknown = hookKinds.find(kind => !Object.hasOwn(PAGE_HOOKS, kind));
  if (unknown) {
    throw new Error(`Unsupported page hook "${unknown}". Allowed hooks: ${Object.keys(PAGE_HOOKS).join(', ')}.`);
  }
  if (domainName !== undefined) context.assertName(domainName, 'Domain name');

  const contract = context.contract(pagePath, domainName ?? parts.at(-1)!, backendPath);
  const Domain = toPascalCase(contract.domain);
  const hooksDir = join(context.workspace.repoRoot, FRONTEND_PAGES_ROOT, ...parts, 'hooks');
  const plan = createEmptyPlan();

  for (const [kind, { folder, suffix, summary }] of Object.entries(PAGE_HOOKS)) {
    if (!hookKinds.includes(kind)) continue;
    const name = `use${Domain}${suffix}`;
    const hookPath = join(hooksDir, folder, `${name}.ts`);
    plan.set(hookPath, context.stub(hookPath, {
      name,
      summary,
      reference: `${REFERENCE_PAGE}/hooks/${folder}/useTask${suffix}.ts`,
      contract,
    }));
  }
  return plan;
}

/**
 * Splits a page path of a page name and at most one route family, each PascalCase.
 * @example pageParts(context, 'Admin/Budgets') // ['Admin', 'Budgets']
 */
function pageParts(context: ScaffoldContext, pagePath: string): string[] {
  const parts = pagePath.split('/');
  if (parts.length > 2) throw new Error('Page path must contain a page name with at most one route family.');
  parts.forEach(part => context.assertName(part, 'Each page path segment'));
  return parts;
}
