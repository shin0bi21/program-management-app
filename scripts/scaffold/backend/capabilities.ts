// Plans backend capability folders (`table`, `calendar`, and custom reads) with service stubs that point at Tasks.
import { join } from 'node:path';
import {
  createEmptyPlan,
  toKebabCase,
  toPascalCase,
  type ScaffoldPlan,
  type ScaffoldWorkspace,
} from '../shared/workspace.ts';
import {
  liveReference,
  resolveFeatureSpec,
  validateCapabilities,
  type BackendFeatureSpec,
} from './feature.ts';

const REFERENCE_FEATURE = 'backend/src/features/staff/tasks';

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
 * Populates `<capability>/{contracts,routes}` and a service stub; write the service and its tests from the reference.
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
  const routesPath = join(routesDir, `${stem}.routes.ts`);

  const authHooksFromRoutes = workspace.relativeImport(routesDir, join(backendSrcRoot, 'common/http/authHooks'), '.ts');
  const authTypesFromServices = workspace.relativeImport(servicesDir, join(backendSrcRoot, 'common/types/auth'), '.ts');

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
      import { z } from 'zod';
      import { cursorListFields, cursorPageSchema } from '${queryParamsImport}';
      import { ${domain}FiltersSchema, ${domain}Schema } from '../../common/contracts/${domain}.schemas.ts';

      export const ${domain}SortKeySchema = z.enum(['title']);

      export const ${domain}TableQuerySchema = {
        querystring: ${domain}FiltersSchema.extend(cursorListFields(${domain}SortKeySchema.options, 'title', 'asc')),
        response: { 200: cursorPageSchema(${domain}Schema) },
      };

      export type ${Domain}SortKey = z.infer<typeof ${domain}SortKeySchema>;
      export type ${Domain}TableQuery = z.infer<typeof ${domain}TableQuerySchema.querystring>;
    `));

    plan.set(servicePath, workspace.sourceFile(servicePath, `
      import type { AccessTokenPayload } from '${authTypesFromServices}';
      import type { CursorPage } from '${queryParamsFromServices}';
      import type { ${Domain} } from '../../common/contracts/${domain}.schemas.ts';
      import type { ${Domain}TableQuery } from '../contracts/${stem}.schemas.ts';

      /**
       * Lists matching ${Domain} rows in the requested cursor order.
       * Build it like ${liveReference(workspace, `${REFERENCE_FEATURE}/table/services/taskTable.service.ts`)}.
       * @example await get${Domain}TableData(user, query)
       */
      export async function get${Domain}TableData(_user: AccessTokenPayload, _filterValues: ${Domain}TableQuery): Promise<CursorPage<${Domain}>> {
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
      import { z } from 'zod';
      import { calendarDateSchema, withCalendarRange } from '${dateRangeImport}';
      import { ${domain}FiltersSchema, ${domain}Schema } from '../../common/contracts/${domain}.schemas.ts';

      export const ${domain}CalendarQuerySchema = {
        querystring: withCalendarRange(${domain}FiltersSchema.extend({
          start: calendarDateSchema('Start date'),
          end: calendarDateSchema('End date'),
        })),
        response: { 200: z.array(${domain}Schema) },
      };

      export type ${Domain}CalendarQuery = z.infer<typeof ${domain}CalendarQuerySchema.querystring>;
    `));

    plan.set(servicePath, workspace.sourceFile(servicePath, `
      import type { AccessTokenPayload } from '${authTypesFromServices}';
      import type { ${Domain} } from '../../common/contracts/${domain}.schemas.ts';
      import type { ${Domain}CalendarQuery } from '../contracts/${stem}.schemas.ts';

      /**
       * Loads ${Domain} records intersecting the requested calendar range.
       * Build it like ${liveReference(workspace, `${REFERENCE_FEATURE}/calendar/services/taskCalendar.service.ts`)}.
       * @example await get${Domain}CalendarData(user, query)
       */
      export async function get${Domain}CalendarData(_user: AccessTokenPayload, _filterValues: ${Domain}CalendarQuery): Promise<${Domain}[]> {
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
      import { z } from 'zod';

      export const ${stem}Schema = z.object({
        total: z.number(),
      });

      export const ${stem}QuerySchema = {
        response: { 200: ${stem}Schema },
      };

      export type ${Domain}${Cap} = z.infer<typeof ${stem}Schema>;
    `));

    plan.set(servicePath, workspace.sourceFile(servicePath, `
      import type { AccessTokenPayload } from '${authTypesFromServices}';
      import type { ${Domain}${Cap} } from '../contracts/${stem}.schemas.ts';

      /**
       * Loads ${Domain} ${capability} data within the caller's scope.
       * Build it like ${liveReference(workspace, `${REFERENCE_FEATURE}/dashboard/services/taskDashboard.service.ts`)}.
       * @example await get${Domain}${Cap}Data(user)
       */
      export async function get${Domain}${Cap}Data(_user: AccessTokenPayload): Promise<${Domain}${Cap}> {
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
