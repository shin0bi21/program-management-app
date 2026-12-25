/**
 * Builds calendar range-buffer outlines in memory without writing files.
 * Flow:
 * 1. Validate the page component owner and calendar name.
 * 2. Format calendar range-buffer prompts, its range API adapter, and test outlines.
 * 3. Return the component and adapter destinations for shared publication.
 */
import { join } from 'node:path';

import type { ScaffoldContext, ScaffoldPlan } from '../context.ts';

/**
 * Plans a page calendar, its range API adapter, and test outlines without writing files.
 * Rejects unsupported owner paths/names through the shared context validators.
 * @param ownerPath - Repository-relative components directory belonging to a page.
 * @param name - Domain component name ending in Calendar, such as ScheduleCalendar.
 * @returns Formatted component, API adapter, and test sources keyed by their destination paths.
 * @example calendarPlan(context, 'frontend/src/pages/Staff/Schedules/components', 'ScheduleCalendar')
 * // Plans ScheduleCalendar.tsx, api/scheduleCalendar.api.ts, and their tests.
 */
export function calendarPlan(context: ScaffoldContext, ownerPath: string, name: string): ScaffoldPlan {
  // 1. Validate the requested owner and derive destination names.
  const owner = context.pageComponentsOwner(ownerPath, 'Calendar');
  const directory = context.componentOwner(owner, name, 'Calendar', 'Calendar');
  const title = name.replace(/Calendar$/, '');
  const camelName = `${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  const apiDirectory = join(directory, 'api');
  const loaderName = `get${name}Data`;
  const clientImport = context.relativeImport(apiDirectory, join(context.frontendRoot, 'http/client'));

  // 2. Format the component source without writing destination files.
  const component = context.sourceFile(
    join(directory, `${name}.tsx`),
    `

    /**
     * Displays a placeholder for the ${title} calendar until its domain data is connected.
     * @example <${name} /> shows the ${title} calendar setup prompt.
     */
    export default function ${name}() {
      // TODO: Accept ready (default true), filters, optional dateRange, calendarCacheRef ({ upsert, remove }),
      // reference slices, and selection and actions as Picks of the members it calls
      // (e.g. Pick<ReturnType<typeof use<Domain>Actions>, 'edit'>); destructure those callbacks for stable deps.
      // Extract hooks/use${name}Data.ts around ${loaderName} for useDataBuffer range loading (passing enabled, rangeKey, and resetKey)
      // and calendarCacheRef registration. Forward calendar.loading into TimelineCalendar so it owns its loading overlay.
      // Receive shared reference slices as props; never call use<Domain>ReferenceData inside the calendar.
      // Adapt applied filters, inclusive period keys, and AbortSignal to the real domain API.
      // Buffer complete returned domain rows; keep stable identity/range helpers outside the component.
      // Forward error, errorTitle, and onRetry into TimelineCalendar so it renders its load error directly.

      // Display data: derive visibleResources (or visiblePrograms) and visibleItems only when needed.

      // Rendering and interactions: buildItem, getItemCapabilities, domain move/resize handlers,
      // onCellActivate / onItemActivate, then getCellActions. Name substantial callbacks; leave simple forwarding inline.
      // Forward buildItem's calendar contract into Item; the shared shell owns positioning/interactions.

      // Calendar JSX: group layout/periods/availability, rows/selection, items/rendering,
      // item interactions, and cell actions, in that order with blank lines between groups.
      return (
        <section aria-label="${title} calendar">
          TODO: Connect ${title} range data to TimelineCalendar.
        </section>
      );
    }
    `,
  );

  // 3. Format the companion sources and colocated test outlines.
  const test = context.sourceFile(
    join(directory, `${name}.test.tsx`),
    `
    import { describe, it } from 'vitest';

    // Shared TimelineCalendar tests own rendering, geometry, pointer, focus, cleanup, and the Retry interaction.
    // Shared useDataBuffer tests own failed requests and retrying them.
    // Shared page-message suites own aggregation, cleanup, dismissal, severity, and action state.
    // Assert any error title or recovery action specific to this calendar here.

    describe('${name}', () => {
      it.todo('allows domain actions only for writable records');
      it.todo('forwards the complete page filters, requested range, and AbortSignal to the API adapter');
      it.todo('adapts complete API rows into the calendar range buffer');
      it.todo('maps supported cell, item, move, and resize callbacks to page actions');
    });
    `,
  );
  const adapter = context.sourceFile(
    join(apiDirectory, `${camelName}.api.ts`),
    `
    import type { DateRange } from '${context.relativeImport(apiDirectory, join(context.frontendRoot, 'common/utils/dateRange'))}';
    import { apiClient, type RequestOptions } from '${clientImport}';

    // TODO: Replace this outline with the complete domain API row type from the page's types.ts.
    export interface ${title}Row { id: string }

    /**
     * Loads complete ${title} records intersecting an inclusive calendar range.
     * @param range - Inclusive YYYY-MM-DD viewport bounds.
     * @param opts - Request cancellation options supplied by the calendar buffer.
     * @example ${loaderName}({ start: '2026-08-10', end: '2026-08-12' }, { signal })
     */
    export function ${loaderName}(range: DateRange, opts?: RequestOptions): Promise<${title}Row[]> {
      // TODO: Accept applied filters first and serialize them with the page's apply<Domain>Filters.
      const params = new URLSearchParams({ ...range });

      // TODO: Replace the placeholder path with the domain calendar endpoint.
      return apiClient.get<${title}Row[]>(\`/TODO/calendar?\${params}\`, opts);
    }
    `,
  );
  const adapterTest = context.sourceFile(
    join(apiDirectory, `${camelName}.api.test.ts`),
    `// @vitest-environment node

    import { describe, it } from 'vitest';

    // This adapter owns the endpoint path, serialized filters and range, and cancellation.
    // Mock '${clientImport}' and assert the path and options apiClient.get receives.

    describe('${camelName} API', () => {
      it.todo('sends filtered calendar bounds and cancellation to the calendar endpoint');
    });
    `,
  );

  // 4. Return all sources together for conflict validation and publication.
  return {
    files: new Map([
      [join(directory, `${name}.tsx`), component],
      [join(directory, `${name}.test.tsx`), test],
      [join(apiDirectory, `${camelName}.api.ts`), adapter],
      [join(apiDirectory, `${camelName}.api.test.ts`), adapterTest],
    ]),
  };
}
