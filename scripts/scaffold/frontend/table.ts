/**
 * Builds table and component-owned data outlines in memory without writing files.
 * Flow:
 * 1. Validate the page component owner and table name.
 * 2. Format component, table data hook, and test outlines.
 * 3. Return component and component-hook destinations for shared publication.
 */
import { join } from 'node:path';

import type { ScaffoldContext, ScaffoldPlan } from './index.ts';

/**
 * Plans a page-owned table, cursor-data hook, and test outlines without writing files.
 * Rejects unsupported owner paths/names through the shared context validators.
 * @param ownerPath - Root or route-family page components directory, relative to the repository.
 * @param name - PascalCase component name with a domain prefix and Table suffix.
 * @returns Four formatted source files keyed by their destination paths.
 * @example tablePlan(context, 'frontend/src/pages/Staff/Schedules/components', 'ScheduleTable')
 * // Plans ScheduleTable.tsx, hooks/useScheduleTableData.ts, and their tests.
 */
export function tablePlan(context: ScaffoldContext, ownerPath: string, name: string): ScaffoldPlan {
  // 1. Validate the requested owner and derive destination names.
  const owner = context.pageComponentsOwner(ownerPath, 'Table');
  const directory = context.componentOwner(owner, name, 'Table', 'Table');
  const hookName = `use${name}Data`;
  const title = name.replace(/Table$/, '');
  const dataDirectory = join(directory, 'hooks');

  // 2. Format the component source without writing destination files.
  const component = context.sourceFile(
    join(directory, `${name}.tsx`),
    `
    import type { ReactElement } from 'react';
    import ${hookName} from '${context.relativeImport(directory, join(dataDirectory, hookName))}';

    /**
     * Displays a placeholder for the ${title} collection until shared Table wiring is implemented.
     * @example <${name} /> displays the table integration prompt.
     */
    export default function ${name}(): ReactElement {
      // TODO: Accept the page queryKey, columns (from hooks/use${name}.tsx), and narrowed Pick slices of preferences, selection, and actions.
      // TODO: Report query errors with matching retries and out-of-order notices (tableRefreshMessage) here via usePageMessageReporter(undefined, ...).
      const table = ${hookName}();

      return (
        <section aria-label="${title} table" data-loading={table.loading || undefined}>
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
    // TODO: Replace this outline with the complete domain API row type.
    interface ${title}Row { id: string }

    interface ${title}TableData {
      rows: ${title}Row[];
      loading: boolean;
    }

    /**
     * Supplies complete ${title} rows for the table's applied filters and sorting.
     * @returns An empty row list with loading disabled; no request is made yet.
     * @example ${hookName}() returns { rows: [], loading: false }.
     */
    export default function ${hookName}(): ${title}TableData {
      // TODO: Use useInfiniteListQuery<${title}Row> under the page-owned table-only queryKey prefix.
      // Receive applied filters, sorting, and enabled gate as arguments; place table-only endpoints in api/ (tested under // @vitest-environment node).
      // Cache complete API rows directly; forward signal and cursor so the backend owns page size, filtering, and sorting.
      // Export a pure get${title}SortValue helper and pass ordering so cursor-list cache updates in use<Domain>Actions detect out-of-order edits.
      // Keep column definitions in hooks/use${name}.tsx (with hooks/use${name}.test.tsx) so PageContainer and ${name} share one contract.
      const rows: ${title}Row[] = [];
      return { rows, loading: false };
    }
    `,
  );
  const test = context.sourceFile(
    join(directory, `${name}.test.tsx`),
    `
    // Test domain cells, actions, and selection wiring here; shared Table owns rendering,
    // sorting controls, resizing, and scroll triggers. The query hook owns page fetching.
    // Pure policies own eligibility matrices.
    // Shared page-message suites own aggregation, cleanup, dismissal, severity, and action state.
    // Test only domain message choices and recovery actions here; omit generic reporter callback assertions.
    import { describe, it } from 'vitest';

    describe('${name}', () => {
      it.todo('renders domain cell values for the loaded records');
      it.todo('invokes row actions for the correct record only when permitted');
      it.todo('forwards the selected record and its selection event to the page');
    });
    `,
  );
  const hookTest = context.sourceFile(
    join(dataDirectory, `${hookName}.test.ts`),
    `
    // This hook owns adapter inputs, query identity, and domain row shaping.
    // useInfiniteListQuery owns accumulation, loading, refresh, and retry mechanics.
    // Mock that shared owner and invoke its request callback for domain inputs.
    // Keep shaping checks only when this hook transforms values; omit unchanged row passthrough.
    import { describe, it } from 'vitest';

    describe('${hookName}', () => {
      it.todo('builds the complete domain query key and honors enabled gates');
      it.todo('forwards filters, sorting, cursor, and AbortSignal to the API adapter');
    });
    `,
  );

  // 4. Return all sources together for conflict validation and publication.
  return {
    files: new Map([
      [join(directory, `${name}.tsx`), component],
      [join(directory, `${name}.test.tsx`), test],
      [join(dataDirectory, `${hookName}.ts`), hook],
      [join(dataDirectory, `${hookName}.test.ts`), hookTest],
    ]),
  };
}
