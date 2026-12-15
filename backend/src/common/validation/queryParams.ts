import { z } from 'zod';

const sortDirectionSchema = z.enum(['asc', 'desc']);

/**
 * Defines cursor-list sorting and the continuation cursor; these lists always return pages.
 * @param sortKeys - Fields the list supports for sorting.
 * @param defaultSort - Field used when the request omits sort.
 * @param defaultDirection - Order used when the request omits direction.
 * @example cursorListFields(['name'], 'name', 'asc') // sort=name&direction=asc&cursor=...
 */
export function cursorListFields<T extends readonly [string, ...string[]]>(sortKeys: T, defaultSort: T[number], defaultDirection: 'asc' | 'desc') {
  return {
    sort: z.enum(sortKeys).optional().default(defaultSort),
    direction: sortDirectionSchema.optional().default(defaultDirection),
    cursor: z.string().max(2048).optional(),
  };
}
