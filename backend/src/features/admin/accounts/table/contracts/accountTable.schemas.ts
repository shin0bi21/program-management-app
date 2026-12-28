import { z } from 'zod';
import { cursorListFields, cursorPageSchema } from '../../../../../common/contracts/validation/queryParams.ts';
import { accountFiltersSchema, accountSchema } from '../../common/contracts/account.schemas.ts';

export const accountSortKeySchema = z.enum(['name', 'email', 'role', 'status', 'createdAt']);

export const accountTableQuerySchema = {
  querystring: accountFiltersSchema.extend(cursorListFields(accountSortKeySchema.options, 'name', 'asc')),
  response: { 200: cursorPageSchema(accountSchema) },
};

export type AccountSortKey = z.infer<typeof accountSortKeySchema>;
export type AccountTableQuery = z.infer<typeof accountTableQuerySchema.querystring>;
