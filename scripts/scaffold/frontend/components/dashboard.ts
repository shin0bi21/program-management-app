/**
 * Plans a page-owned dashboard and its test outline without writing files.
 */
import { join } from 'node:path';
import type { ScaffoldContext, ScaffoldPlan } from '../context.ts';

/**
 * Plans a dashboard using the shared component and a colocated test outline.
 * @param ownerPath - A page's components directory or a PascalCase dashboard directory beneath it.
 * @param name - A PascalCase name with a domain prefix before Dashboard.
 * @returns Component and test source keyed by destination paths.
 * @example dashboardPlan(context, 'frontend/src/pages/Staff/Tasks/components', 'TaskOverviewDashboard')
 */
export function dashboardPlan(context: ScaffoldContext, ownerPath: string, name: string): ScaffoldPlan {
  const owner = context.dashboardOwner(ownerPath);
  const directory = context.componentOwner(owner, name, 'Dashboard', 'Dashboard');
  const summary = name.replace(/Dashboard$/, '');
  const shellImport = context.relativeImport(directory, join(context.frontendRoot, 'common/components/Dashboard/Dashboard'));
  const componentPath = join(directory, `${name}.tsx`);
  const testPath = join(directory, `${name}.test.tsx`);

  const component = context.sourceFile(componentPath, `
    import { Dashboard } from '${shellImport}';

    /**
     * Displays this dashboard's summary.
     * @example <${name} />
     */
    export default function ${name}() {
      // TODO: Accept ready (default true) for page-supplied dependency loading, page-owned queryKey, and selected record/ID props as needed.
      // Combine !ready with query loading and pass loading into Dashboard so it owns one centered loading state.
      // Add colocated api/ and hooks/use${summary}Data.ts when this dashboard fetches its own data.
      // Render MessageOverlay inline for a local load failure and pass the query's refetch callback as its action.
      return <Dashboard title="TODO: Dashboard title">TODO: Dashboard content</Dashboard>;
    }
  `);
  const test = context.sourceFile(testPath, `
    import { describe, it } from 'vitest';

    describe('${name}', () => {
      it.todo('covers the dashboard behavior');
    });
  `);

  return { files: new Map([[componentPath, component], [testPath, test]]) };
}
