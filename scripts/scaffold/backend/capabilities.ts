// Plans backend capability folders (`table`, `calendar`, and custom reads) with service stubs that point at Tasks.
import { join } from 'node:path';
import {
  createEmptyPlan,
  liveReference,
  testOutline,
  toKebabCase,
  toPascalCase,
  type ScaffoldPlan,
  type ScaffoldWorkspace,
} from '../shared/workspace.ts';
import {
  resolveFeatureSpec,
  validateCapabilities,
  type BackendFeatureSpec,
} from './feature.ts';

const REFERENCE_FEATURE = 'backend/src/features/staff/tasks';

/** Each capability's live service test and the sections to cover; custom reads follow the dashboard. */
const SERVICE_TESTS = {
  table: { reference: 'table/services/taskTable.service.test.ts', sections: ['Filters', 'Sort order and pages', 'Which records each user sees'] },
  calendar: { reference: 'calendar/services/taskCalendar.service.test.ts', sections: ['Date range', 'Filters', 'Which records each user sees'] },
  dashboard: { reference: 'dashboard/services/taskDashboard.service.test.ts', sections: ['Returned data', 'Which records each user sees'] },
} as const;

/**
 * Plans one new capability folder under a backend feature without editing existing files.
 * @example planBackendCapability(workspace, 'admin/budgets', 'budget', 'table')
 */
export function planBackendCapability(
  workspace: ScaffoldWorkspace,
  featurePath: string,
  domain: string,
  capability: string,
): ScaffoldPlan {
  const spec = resolveFeatureSpec(workspace, featurePath, domain);
  const [validated] = validateCapabilities([capability]);
  const plan = createEmptyPlan();

  addCapabilityFiles(workspace, spec, validated!, plan);
  return plan;
}

/**
 * Populates `<capability>/{contracts,routes,services}`; the contract's feature-specific schemas and the service are stubs,
 * and the service gets a test outline.
 * @example addCapabilityFiles(workspace, spec, 'table', plan)
 */
export function addCapabilityFiles(
  workspace: ScaffoldWorkspace,
  spec: BackendFeatureSpec,
  capability: string,
  plan: ScaffoldPlan,
): void {
  const { domain, Domain, resource, featureDir, backendSrcRoot } = spec;
  const Cap = toPascalCase(capability);
  const stem = `${domain}${Cap}`;
  const capDir = join(featureDir, capability);
  const contractsDir = join(capDir, 'contracts');
  const servicesDir = join(capDir, 'services');
  const routesDir = join(capDir, 'routes');

  const schemasPath = join(contractsDir, `${stem}.schemas.ts`);
  const servicePath = join(servicesDir, `${stem}.service.ts`);
  const serviceTestPath = join(servicesDir, `${stem}.service.test.ts`);
  const routesPath = join(routesDir, `${stem}.routes.ts`);

  const authHooksFromRoutes = workspace.relativeImport(routesDir, join(backendSrcRoot, 'common/http/authHooks'), '.ts');
  const authTypesFromServices = workspace.relativeImport(servicesDir, join(backendSrcRoot, 'common/types/auth'), '.ts');

  const { reference, sections } = SERVICE_TESTS[capability === 'table' || capability === 'calendar' ? capability : 'dashboard'];
  plan.set(serviceTestPath, testOutline(workspace, serviceTestPath, `${Domain} ${capability} service`, sections, `${REFERENCE_FEATURE}/${reference}`));

  if (capability === 'table') {
    const queryParamsFromServices = workspace.relativeImport(
      servicesDir,
      join(backendSrcRoot, 'common/contracts/validation/queryParams'),
      '.ts',
    );
    const queryParamsImport = workspace.relativeImport(
      contractsDir,
      join(backendSrcRoot, 'common/contracts/validation/queryParams'),
      '.ts',
    );

    plan.set(schemasPath, workspace.sourceFile(schemasPath, `
      // Build it like ${liveReference(workspace, `${REFERENCE_FEATURE}/table/contracts/taskTable.schemas.ts`)}.
      import { z } from 'zod';
      import { cursorListFields, cursorPageSchema } from '${queryParamsImport}';

      export const ${domain}TableQuerySchema = {
        querystring: z.object(cursorListFields(...${stem}Sort())),
        response: { 200: cursorPageSchema(${stem}RowSchema()) },
      };

      export type ${Domain}TableQuery = z.infer<typeof ${domain}TableQuerySchema.querystring>;
      export type ${Domain}TableRow = z.infer<ReturnType<typeof ${stem}RowSchema>>;

      /** Replace with the table's sort keys, default key, and default direction. */
      function ${stem}Sort(): Parameters<typeof cursorListFields> {
        throw new Error('${stem}Sort is not built yet.');
      }

      ${schemaStub(`${stem}RowSchema`, 'one table row')}
    `));

    plan.set(servicePath, workspace.sourceFile(servicePath, `
      import type { SessionUser } from '${authTypesFromServices}';
      import type { CursorPage } from '${queryParamsFromServices}';
      import type { ${Domain}TableQuery, ${Domain}TableRow } from '../contracts/${stem}.schemas.ts';

      /**
       * Lists matching ${Domain} rows in the requested cursor order.
       * Build it like ${liveReference(workspace, `${REFERENCE_FEATURE}/table/services/taskTable.service.ts`)}.
       * @example await get${Domain}TableData(user, query)
       */
      export async function get${Domain}TableData(_user: SessionUser, _filterValues: ${Domain}TableQuery): Promise<CursorPage<${Domain}TableRow>> {
        throw new Error('get${Domain}TableData is not built yet.');
      }
    `));

    plan.set(routesPath, workspace.sourceFile(routesPath, `
      import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
      import { authenticate, requirePermission } from '${authHooksFromRoutes}';
      import { ${domain}TableQuerySchema } from '../contracts/${stem}.schemas.ts';
      import { get${Domain}TableData } from '../services/${stem}.service.ts';

      /** Registers the paginated ${Domain} table read. */
      const ${stem}Routes: FastifyPluginAsyncZod = async app => {
        app.get('/', {
          preValidation: [authenticate, requirePermission('read:${resource}'), app.limits.general],
          schema: ${domain}TableQuerySchema,
        }, request => get${Domain}TableData(request.user, request.query));
      };

      export default ${stem}Routes;
    `));
  } else if (capability === 'calendar') {
    const dateRangeImport = workspace.relativeImport(
      contractsDir,
      join(backendSrcRoot, 'common/contracts/validation/dateRange'),
      '.ts',
    );

    plan.set(schemasPath, workspace.sourceFile(schemasPath, `
      // Build it like ${liveReference(workspace, `${REFERENCE_FEATURE}/calendar/contracts/taskCalendar.schemas.ts`)}.
      import { z } from 'zod';
      import { calendarDateSchema, withCalendarRange } from '${dateRangeImport}';

      export const ${domain}CalendarQuerySchema = {
        querystring: withCalendarRange(z.object({
          start: calendarDateSchema('Start date'),
          end: calendarDateSchema('End date'),
        })),
        response: { 200: z.array(${stem}RecordSchema()) },
      };

      export type ${Domain}CalendarQuery = z.infer<typeof ${domain}CalendarQuerySchema.querystring>;
      export type ${Domain}CalendarRecord = z.infer<ReturnType<typeof ${stem}RecordSchema>>;

      ${schemaStub(`${stem}RecordSchema`, 'one calendar record')}
    `));

    plan.set(servicePath, workspace.sourceFile(servicePath, `
      import type { SessionUser } from '${authTypesFromServices}';
      import type { ${Domain}CalendarQuery, ${Domain}CalendarRecord } from '../contracts/${stem}.schemas.ts';

      /**
       * Loads ${Domain} records intersecting the requested calendar range.
       * Build it like ${liveReference(workspace, `${REFERENCE_FEATURE}/calendar/services/taskCalendar.service.ts`)}.
       * @example await get${Domain}CalendarData(user, query)
       */
      export async function get${Domain}CalendarData(_user: SessionUser, _filterValues: ${Domain}CalendarQuery): Promise<${Domain}CalendarRecord[]> {
        throw new Error('get${Domain}CalendarData is not built yet.');
      }
    `));

    plan.set(routesPath, workspace.sourceFile(routesPath, `
      import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
      import { authenticate, requirePermission } from '${authHooksFromRoutes}';
      import { ${domain}CalendarQuerySchema } from '../contracts/${stem}.schemas.ts';
      import { get${Domain}CalendarData } from '../services/${stem}.service.ts';

      /** Registers the ${Domain} calendar range read. */
      const ${stem}Routes: FastifyPluginAsyncZod = async app => {
        app.get('/calendar', {
          preValidation: [authenticate, requirePermission('read:${resource}'), app.limits.general],
          schema: ${domain}CalendarQuerySchema,
        }, request => get${Domain}CalendarData(request.user, request.query));
      };

      export default ${stem}Routes;
    `));
  } else {
    const endpoint = `/${toKebabCase(capability)}`;
    plan.set(schemasPath, workspace.sourceFile(schemasPath, `
      // Build it like ${liveReference(workspace, `${REFERENCE_FEATURE}/dashboard/contracts/taskDashboard.schemas.ts`)}.
      import type { z } from 'zod';

      export const ${stem}QuerySchema = {
        response: { 200: ${stem}Schema() },
      };

      export type ${Domain}${Cap} = z.infer<ReturnType<typeof ${stem}Schema>>;

      ${schemaStub(`${stem}Schema`, `the ${capability} response`)}
    `));

    plan.set(servicePath, workspace.sourceFile(servicePath, `
      import type { SessionUser } from '${authTypesFromServices}';
      import type { ${Domain}${Cap} } from '../contracts/${stem}.schemas.ts';

      /**
       * Loads ${Domain} ${capability} data within the caller's scope.
       * Build it like ${liveReference(workspace, `${REFERENCE_FEATURE}/dashboard/services/taskDashboard.service.ts`)}.
       * @example await get${Domain}${Cap}Data(user)
       */
      export async function get${Domain}${Cap}Data(_user: SessionUser): Promise<${Domain}${Cap}> {
        throw new Error('get${Domain}${Cap}Data is not built yet.');
      }
    `));

    plan.set(routesPath, workspace.sourceFile(routesPath, `
      import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
      import { authenticate, requirePermission } from '${authHooksFromRoutes}';
      import { ${stem}QuerySchema } from '../contracts/${stem}.schemas.ts';
      import { get${Domain}${Cap}Data } from '../services/${stem}.service.ts';

      /** Registers the ${Domain} ${capability} read. */
      const ${stem}Routes: FastifyPluginAsyncZod = async app => {
        app.get('${endpoint}', {
          preValidation: [authenticate, requirePermission('read:${resource}'), app.limits.general],
          schema: ${stem}QuerySchema,
        }, request => get${Domain}${Cap}Data(request.user));
      };

      export default ${stem}Routes;
    `));
  }
}

/**
 * Renders an unfinished schema function, so a contract's shape stays with its author.
 * @example schemaStub('budgetTableRowSchema', 'one table row')
 */
function schemaStub(name: string, subject: string): string {
  return `/** Replace with the schema for ${subject}. */
    function ${name}(): z.ZodType {
      throw new Error('${name} is not built yet.');
    }`;
}
