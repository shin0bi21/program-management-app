/**
 * Builds table and component-owned data outlines in memory without writing files.
 * Flow:
 * 1. Validate the page component owner and table name.
 * 2. Format component, table data hook, API adapter, and adapter test outlines around the contract sort-key schema.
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
  const sortKeySchema = `${title.charAt(0).toLowerCase()}${title.slice(1)}SortKeySchema`;
  const clientImport = context.relativeImport(apiDirectory, join(context.frontendRoot, 'http/client'));
  const featuresImport = (fromDirectory: string) => context.relativeImport(fromDirectory, join(context.repoRoot, 'backend/src/features'));
  const cursorPageImport = context.relativeImport(apiDirectory, join(context.repoRoot, 'backend/src/common/contracts/validation/queryParams'));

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
      // TODO: Accept ready (default true), the page queryKey, columns (from hooks/use${name}.tsx), preferences typed as
      // ReturnType<typeof useTablePreferences<${title}SortKey>>, and selection as a Pick<ReturnType<typeof use<Domain>Selection>, ...>.
      // Forward ready into ${hookName} so the Table mounts immediately and owns its loading state.
      // The page creates preferences with useTablePreferences({ key, tableKeys: ${sortKeySchema}.options, defaultSorting }),
      // and the Table receives sortableColumns={${sortKeySchema}.options}, so the contract owns the only sort-key list.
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
    import type { ${title} } from '${featuresImport(dataDirectory)}/<feature>/contracts/<item>.schemas';

    /**
     * Supplies complete ${title} rows for the table's applied filters and sorting.
     * @returns An empty row list with loading disabled; no request is made yet.
     * @example ${hookName}() returns { rows: [], loading: false }.
     */
    export default function ${hookName}() {
      // TODO: Return useInfiniteListQuery<${title}> directly under the page-owned table-only queryKey prefix.
      // Receive applied filters, sorting typed ListSort<${title}SortKey>, and enabled (from ready, default true) as arguments; key the query
      // by [...queryKey, filters, sorting] and load pages through ${loaderName}.
      // Cache complete API rows directly; forward signal and cursor so the backend owns page size, filtering, and sorting.
      // Keep a pure get${title}SortValue helper, a { [key]: value }[key] map over ${title}SortKey, and pass ordering so cursor-list cache updates in use<Domain>Actions detect out-of-order edits.
      // Keep column definitions in hooks/use${name}.tsx (typing the column array once inside the hook as useMemo<TableColumnDef<${title}>[]>, with hooks/use${name}.test.tsx) so PageContainer and ${name} share one contract.
      const rows: ${title}[] = [];
      return { rows, loading: false };
    }
    `,
  );
  const adapter = context.sourceFile(
    join(apiDirectory, `${camelName}.api.ts`),
    `
    import { apiClient, type RequestOptions } from '${clientImport}';
    import type { CursorRequest } from '${context.relativeImport(apiDirectory, join(context.frontendRoot, 'query/types'))}';
    import type { CursorPage } from '${cursorPageImport}';
    // TODO: Point at the domain contract. It declares ${sortKeySchema} = z.enum([...]), feeds its .options to
    // cursorListFields on the list route, and exports the ${title} row and ${title}SortKey types.
    import type { ${title}, ${title}SortKey } from '${featuresImport(apiDirectory)}/<feature>/contracts/<item>.schemas';

    /**
     * Loads one ${title} page in the requested table order.
     * @param opts - Request cancellation options.
     * @param pagination - Required sort, direction, and optional continuation cursor.
     * @example ${loaderName}({ signal }, { key: 'created', direction: 'desc' })
     */
    export function ${loaderName}(
      opts: RequestOptions | undefined,
      pagination: CursorRequest<${title}SortKey>,
    ): Promise<CursorPage<${title}>> {
      // TODO: Accept applied filters first and serialize them with the page's apply<Domain>Filters.
      const params = new URLSearchParams();
      params.set('sort', pagination.key);
      params.set('direction', pagination.direction);
      if (pagination.cursor) params.set('cursor', pagination.cursor);

      // TODO: Replace the placeholder path with the domain list endpoint.
      return apiClient.get<CursorPage<${title}>>(\`/TODO?\${params}\`, opts);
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
