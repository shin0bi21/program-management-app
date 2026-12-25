/**
 * Builds collection-page source outlines in memory; this module does not write files.
 * Flow:
 * 1. Validate page segments and derive the page/data destinations.
 * 2. Format the route component outline.
 * 3. Format page tests, the reference data owner, the page API adapter, and their test outlines.
 * 4. Return the plan for the CLI's shared conflict checks and publication.
 */
import { join } from 'node:path';

import type { ScaffoldContext, ScaffoldPlan } from '../context.ts';

/**
 * Plans a collection page, reference data owner, page API adapter, and their test outlines without writing files.
 * Rejects paths deeper than one route family or segments that are not PascalCase.
 * @param context - Validated frontend destinations and in-memory source formatter.
 * @param pagePath - A page name, optionally prefixed by a route family, such as Staff/Schedules.
 * @param domainName - Optional singular PascalCase domain prefix when the route name is plural (e.g. Schedule).
 * @returns Formatted source files keyed by their destination paths under pages/.
 * @example pagePlan(context, 'Staff/Schedules', 'Schedule') // Plans Schedules.tsx, useScheduleReferenceData.ts, api/schedules.api.ts, and their tests.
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
  const apiDirectory = join(directory, 'api');
  const camelName = `${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  const clientImport = context.relativeImport(apiDirectory, join(context.frontendRoot, 'http/client'));

  const pageContainerImport = context.relativeImport(
    directory,
    join(context.frontendRoot, 'common/components/PageContainer/PageContainer'),
  );

  // 2. Format the route and its test outline.
  const component = context.sourceFile(
    join(directory, `${name}.tsx`),
    `
    import PageContainer from '${pageContainerImport}';

    /**
     * Coordinates shared ${name} context and supplies the collection page layout.
     * @example <${name} />
     */
    export default function ${name}() {
      // TODO: Import and destructure named reference queries directly when the route needs them.
      // TODO: Define page-owned *_QUERY_KEY / *_TABLE_QUERY_KEY constants and pass them to actions, table, and dashboards.
      // TODO: Keep page-shared endpoints and filter serializers in api/${camelName}.api.ts; colocate component-exclusive endpoints in components/<Owner>/api/.
      // TODO: Compose preferences, selection, actions, and table columns (use<Domain>Table) so the route stays layout composition.
      // Pass route-owned lookup errors to PageContainer with messages={[lookupError]}.
      // Child views render feedback for their own requests.
      // Define dashboardContainer before the body when the route needs it.
      const body = <p>TODO: Add the ${name} table.</p>;
      // Gate cycle-bounded calendars (cursor-paginated tables stay available) and define actions and dialogs before the final return.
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

    // Follow docs/local-development/workflows/testing.md#test-ownership.
    // Spy-wrap PageContainer to assert route wiring without re-testing PageContainer internals.
    describe('${name}', () => {
      it.todo('covers page-owned preferences, selection, and coordination where applicable');
    });
    `,
  );

  // 3. Format shared reference data, the page API adapter, and their test outlines.
  const hook = context.sourceFile(
    join(directory, `hooks/data/${hookName}.ts`),
    `
    /**
     * Supplies shared ${domain} reference lookups used by page preferences and children.
     * Descendants receive reference context; each view owns its query results.
     * @example const { cycleData } = ${hookName}()
     */
    export default function ${hookName}() {
      // TODO: Compose the shared reference queries from common/features/referenceData and return them by name
      // (e.g. cycleData: useCycleReferences()); let the hook infer its return.
      // use${domain}Preferences types each lookup it reads as ReferenceDataQuery<T>.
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
  const adapter = context.sourceFile(
    join(apiDirectory, `${camelName}.api.ts`),
    `
    import { apiClient } from '${clientImport}';

    // TODO: Replace these outlines with the domain record and editor input types from ../types.ts.
    export interface ${domain} { id: string }
    export type Set${domain}Input = Omit<${domain}, 'id'>;

    // TODO: Add page-shared reads and the apply${domain}Filters serializer that table and calendar adapters share.

    /**
     * Creates or updates a ${domain} record and returns the complete saved record.
     * @param input - ${domain} editor fields on create, or fields to change on edit.
     * @param id - Existing record ID; omit to create.
     * @example set${domain}(input, 'record-1') // updates an existing record
     */
    export function set${domain}(input: Set${domain}Input, id?: ${domain}['id']): Promise<${domain}>;
    export function set${domain}(input: Partial<Set${domain}Input>, id: ${domain}['id']): Promise<${domain}>;
    export function set${domain}(input: Set${domain}Input | Partial<Set${domain}Input>, id?: ${domain}['id']): Promise<${domain}> {
      // TODO: Replace the placeholder paths with the domain endpoints.
      return id ? apiClient.patch<${domain}>(\`/TODO/\${id}\`, input) : apiClient.post<${domain}>('/TODO', input);
    }

    /**
     * Deletes a ${domain} record after the backend verifies access.
     * @param id - Record to delete.
     * @example delete${domain}('record-1')
     */
    export function delete${domain}(id: ${domain}['id']): Promise<void> {
      return apiClient.delete<void>(\`/TODO/\${id}\`);
    }
    `,
  );
  const adapterTest = context.sourceFile(
    join(apiDirectory, `${camelName}.api.test.ts`),
    `// @vitest-environment node

    import { describe, it } from 'vitest';

    // This adapter owns endpoint paths, HTTP methods, serialized inputs, and cancellation.
    // Mock '${clientImport}' and assert the path, method, and body apiClient receives.
    // Keep only the commands this page supports.

    describe('${camelName} API', () => {
      it.todo('creates without an ID and replaces an existing record by ID');
      it.todo('deletes the selected record');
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
      [join(apiDirectory, `${camelName}.api.ts`), adapter],
      [join(apiDirectory, `${camelName}.api.test.ts`), adapterTest],
    ]),
  };
}
