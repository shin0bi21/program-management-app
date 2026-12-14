/**
 * Builds collection-page source outlines in memory; this module does not write files.
 * Flow:
 * 1. Validate page segments and derive the page/data destinations.
 * 2. Format the route component outline.
 * 3. Format page tests, the reference data owner, and its test outline.
 * 4. Return the plan for the CLI's shared conflict checks and publication.
 */
import { join } from 'node:path';

import type { ScaffoldContext, ScaffoldPlan } from '../context.ts';

/**
 * Plans a collection page, reference data owner, and their test outlines without writing files.
 * Rejects paths deeper than one route family or segments that are not PascalCase.
 * @param context - Validated frontend destinations and in-memory source formatter.
 * @param pagePath - A page name, optionally prefixed by a route family, such as Staff/Schedules.
 * @param domainName - Optional singular PascalCase domain prefix when the route name is plural (e.g. Schedule).
 * @returns Formatted source files keyed by their destination paths under pages/.
 * @example pagePlan(context, 'Staff/Schedules', 'Schedule') // Plans Schedules.tsx, useScheduleReferenceData.ts, and their tests.
 */
export function pagePlan(context: ScaffoldContext, pagePath: string, domainName?: string): ScaffoldPlan {
  // 1. Validate the requested owner and derive destination names.
  const parts = pagePath.split('/');
  if (parts.length < 1 || parts.length > 2) {
    throw new Error('Page path must contain a page name with at most one route family.');
  }
  parts.forEach(part => context.assertPascalCase(part, 'Each page path segment'));
  if (domainName !== undefined) context.assertPascalCase(domainName, 'Domain name');

  const name = parts[parts.length - 1];
  const domain = domainName ?? name;
  const directory = join(context.frontendRoot, 'pages', ...parts);
  const hookName = `use${domain}ReferenceData`;

  const pageContainerImport = context.relativeImport(
    directory,
    join(context.frontendRoot, 'common/components/PageContainer/PageContainer'),
  );

  // 2. Format the route and its test outline.
  const component = context.sourceFile(
    join(directory, `${name}.tsx`),
    `
    import type { ReactElement } from 'react';
    import PageContainer from '${pageContainerImport}';

    /**
     * Coordinates shared ${name} context and supplies the collection page layout.
     * @example <${name} />
     */
    export default function ${name}(): ReactElement {
      // TODO: Import and destructure named reference queries directly when the route needs them.
      // TODO: Define page-owned *_QUERY_KEY / *_TABLE_QUERY_KEY constants and pass them to actions, table, and dashboards.
      // TODO: Place page-shared endpoints and filter serializers in api/<page>.api.ts; colocate component-exclusive endpoints in components/<Owner>/api/.
      // TODO: Compose preferences, selection, actions, and table columns (use<Domain>Table) so the route stays layout composition.
      // Define page messages and dashboardContainer before the body when the route needs them.
      const body = <p>TODO: Add the ${name} table.</p>;
      // Gate cycle-bounded views and define actions and dialogs before the final return.
      return <PageContainer
        title="${name}"
        ariaLabel="${name} overview"
        table={body}
      />;
    }
    `,
  );
  const test = context.sourceFile(
    join(directory, `${name}.test.tsx`),
    `
    import { describe, it } from 'vitest';

    // Follow docs/workflows/delivery/testing.md#test-ownership.
    // Spy-wrap PageContainer to assert route wiring without re-testing PageContainer internals.
    describe('${name}', () => {
      it.todo('covers page-owned preferences, selection, and coordination where applicable');
    });
    `,
  );

  // 3. Format shared reference data and its test outline.
  const hook = context.sourceFile(
    join(directory, `hooks/data/${hookName}.ts`),
    `
    // TODO: Add shared reference lookups using ReferenceDataQuery<T> from common/features/referenceData.
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    export interface ${domain}References {
      // Example: programs: ReferenceDataQuery<ProgramOption[]>;
    }

    /**
     * Supplies shared ${domain} reference lookups used by page preferences and children.
     * Descendants receive reference context; each view owns its query results.
     * @example const references = ${hookName}()
     */
    export default function ${hookName}(): ${domain}References {
      // TODO: Compose the shared reference lookups this page needs.
      return {};
    }
    `,
  );
  const hookTest = context.sourceFile(
    join(directory, `hooks/data/${hookName}.test.ts`),
    `
    import { describe, it } from 'vitest';

    describe('${hookName}', () => {
      // Remove this outline if the hook adds no domain behavior to shared lookups.
      it.todo('covers page-owned reference decisions');
    });
    `,
  );

  // 4. Return all sources together for conflict validation and publication.
  return {
    files: new Map([
      [join(directory, `${name}.tsx`), component],
      [join(directory, `${name}.test.tsx`), test],
      [join(directory, `hooks/data/${hookName}.ts`), hook],
      [join(directory, `hooks/data/${hookName}.test.ts`), hookTest],
    ]),
  };
}
