import { z } from 'zod';
import { cursorListFields, cursorPageSchema } from '../../../../common/contracts/validation/queryParams.ts';
import { youthFiltersSchema, youthProfileSchema } from '../../common/contracts/youth.schemas.ts';

export const youthSortKeySchema = z.enum(['firstName', 'lastName', 'dateOfBirth', 'school', 'activeProgram']);

export const youthTableQuerySchema = {
  querystring: youthFiltersSchema.extend(cursorListFields(youthSortKeySchema.options, 'firstName', 'asc')),
  response: { 200: cursorPageSchema(youthProfileSchema) },
};

export type YouthSortKey = z.infer<typeof youthSortKeySchema>;
export type YouthTableQuery = z.infer<typeof youthTableQuerySchema.querystring>;
