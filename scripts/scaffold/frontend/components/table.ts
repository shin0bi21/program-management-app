/**
 * Builds table and component-owned data outlines in memory without writing files.
 * Flow:
 * 1. Validate the page component owner and table name.
 * 2. Format component, table data hook, API adapter, and adapter test outlines.
 * 3. Return component, hook, and adapter destinations for shared publication.
 */
import { join } from 'node:path';

import type { ScaffoldContext, ScaffoldPlan } from '../context.ts';

/**
 * Plans a page-owned table, cursor-data hook, API adapter, and adapter test outline without writing files.
 * Rejects unsupported owner paths/names through the shared context validators.
 * @param ownerPath - Root or route-family page components directory, relative to the repository.
 * @param name - PascalCase component name with a domain prefix and Table suffix.
 * @returns Four formatted source files keyed by their destination paths.
 * @example tablePlan(context, 'frontend/src/pages/Staff/Schedules/components', 'ScheduleTable')
 * // Plans ScheduleTable.tsx, hooks/useScheduleTableData.ts, api/scheduleTable.api.ts, and the adapter test.
 */
export function tablePlan(context: ScaffoldContext, ownerPath: string, name: string): ScaffoldPlan {
  // 1. Validate the requested owner and derive destination names.
  const owner = context.pageComponentsOwner(ownerPath, 'Table');
  const directory = context.componentOwner(owner, name, 'Table', 'Table');
  const hookName = `use${name}Data`;
  const title = name.replace(/Table$/, '');
  const dataDirectory = join(directory, 'hooks');
  const apiDirectory = join(directory, 'api');
  const camelName = `${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  const loaderName = `get${name}Data`;
  const clientImport = context.relativeImport(apiDirectory, join(context.frontendRoot, 'http/client'));

  // 2. Format the component source without writing destination files.
  const component = context.sourceFile(
    join(directory, `${name}.tsx`),
    `
    import ${hookName} from '${context.relativeImport(directory, join(dataDirectory, hookName))}';

    /**
     * Displays a placeholder for the ${title} collection until shared Table wiring is implemented.
     * @example <${name} /> displays the table integration prompt.
     */
    export default function ${name}() {
      // TODO: Accept the page queryKey, columns (from hooks/use${name}.tsx), preferences typed as
      // ReturnType<typeof useTablePreferences<SortKey>>, and selection as a Pick<ReturnType<typeof use<Domain>Selection>, ...>.
      // TODO: Pass the list query directly to the shared Table for loading, retries, and refresh notices.
      const query = ${hookName}();

      return (
        <section aria-label="${title} table" data-loading={query.loading || undefined}>
          TODO: Connect the ${title} collection to the shared Table.
        </section>
      );
    }
    `,
  );

  // 3. Format the companion sources and colocated test outlines.
  const hook = context.sourceFile(
    join(dataDirectory, `${hookName}.ts`),
    `
    import type { ${title}Row } from '${context.relativeImport(dataDirectory, join(apiDirectory, `${camelName}.api`))}';

    /**
     * Supplies complete ${title} rows for the table's applied filters and sorting.
     * @returns An empty row list with loading disabled; no request is made yet.
     * @example ${hookName}() returns { rows: [], loading: false }.
     */
    export default function ${hookName}() {
      // TODO: Return useInfiniteListQuery<${title}Row> directly under the page-owned table-only queryKey prefix.
      // Receive applied filters, sorting, and enabled gate as arguments; load pages through ${loaderName}.
      // Cache complete API rows directly; forward signal and cursor so the backend owns page size, filtering, and sorting.
      // Keep a pure get${title}SortValue helper and pass ordering so cursor-list cache updates in use<Domain>Actions detect out-of-order edits.
      // Keep column definitions in hooks/use${name}.tsx (typing the column array once inside the hook as useMemo<TableColumnDef<${title}Row>[]>, with hooks/use${name}.test.tsx) so PageContainer and ${name} share one contract.
      const rows: ${title}Row[] = [];
      return { rows, loading: false };
    }
    `,
  );
  const adapter = context.sourceFile(
    join(apiDirectory, `${camelName}.api.ts`),
    `
    import { apiClient, type RequestOptions } from '${clientImport}';
    import type { CursorPage, CursorRequest } from '${context.relativeImport(apiDirectory, join(context.frontendRoot, 'query/types'))}';

    // TODO: Replace this outline with the complete domain API row type from the page's types.ts.
    export interface ${title}Row { id: string }

    /**
     * Loads one ${title} page in the requested table order.
     * @param opts - Request cancellation options.
     * @param pagination - Required sort, direction, and optional continuation cursor.
     * @example ${loaderName}({ signal }, { key: 'created', direction: 'desc' })
     */
    export function ${loaderName}(
      opts: RequestOptions | undefined,
      pagination: CursorRequest,
    ): Promise<CursorPage<${title}Row>> {
      // TODO: Accept applied filters first, serialize them with the page's apply<Domain>Filters, and type pagination with the domain sort keys.
      const params = new URLSearchParams();
      params.set('sort', pagination.key);
      params.set('direction', pagination.direction);
      if (pagination.cursor) params.set('cursor', pagination.cursor);

      // TODO: Replace the placeholder path with the domain list endpoint.
      return apiClient.get<CursorPage<${title}Row>>(\`/TODO?\${params}\`, opts);
    }
    `,
  );
  const adapterTest = context.sourceFile(
    join(apiDirectory, `${camelName}.api.test.ts`),
    `// @vitest-environment node

    import { describe, it } from 'vitest';

    // This adapter owns the endpoint path, serialized filters, sorting, cursor, and cancellation.
    // Mock '${clientImport}' and assert the path and options apiClient.get receives.

    describe('${camelName} API', () => {
      it.todo('serializes filters, sorting, pagination, and cancellation options');
    });
    `,
  );

  // 4. Return all sources together for conflict validation and publication.
  return {
    files: new Map([
      [join(directory, `${name}.tsx`), component],
      [join(dataDirectory, `${hookName}.ts`), hook],
      [join(apiDirectory, `${camelName}.api.ts`), adapter],
      [join(apiDirectory, `${camelName}.api.test.ts`), adapterTest],
    ]),
  };
}
