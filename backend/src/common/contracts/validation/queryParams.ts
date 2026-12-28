import { z } from 'zod';

const sortDirectionSchema = z.enum(['asc', 'desc']);

/**
 * Defines cursor-list sorting and the continuation cursor; these lists always return pages.
 * @param sortKeys - Fields the list supports for sorting, such as a sort-key enum's options.
 * @param defaultSort - Field used when the request omits sort.
 * @param defaultDirection - Order used when the request omits direction.
 * @example cursorListFields(['name'], 'name', 'asc') // sort=name&direction=asc&cursor=...
 */
export function cursorListFields<const T extends readonly string[]>(sortKeys: T, defaultSort: T[number], defaultDirection: 'asc' | 'desc') {
  return {
    sort: z.enum(sortKeys).optional().default(defaultSort),
    direction: sortDirectionSchema.optional().default(defaultDirection),
    cursor: z.string().max(2048).optional(),
  };
}

/**
 * Describes one page of a cursor list: its rows and the cursor for the next page, if any.
 * @param rowSchema - Schema of each returned row.
 * @example cursorPageSchema(taskSchema) // { rows: Task[], nextCursor: string | null }
 */
export function cursorPageSchema<T extends z.ZodType>(rowSchema: T) {
  return z.object({ rows: z.array(rowSchema), nextCursor: z.string().nullable() });
}

/**
 * Parses filter values from comma-separated strings or repeated query parameters.
 * @param schema - Validation applied to each supplied filter value.
 * @param max - Optional maximum number of accepted values.
 * @example commaSeparated(z.string().uuid(), 20) // accepts 'a,b' or ['a', 'b']
 */
export function commaSeparated<T extends z.ZodType>(schema: T, max?: number) {
  const array = max === undefined ? z.array(schema) : z.array(schema).max(max);
  return z.preprocess(value => {
    if (value === undefined) return [];
    const values = Array.isArray(value) ? value : [value];
    return values.flatMap(item => {
      if (typeof item !== 'string') return item;
      return item ? item.split(',') : [];
    });
  }, array);
}

/** One page of rows from a cursor list endpoint. */
export type CursorPage<T> = z.infer<ReturnType<typeof cursorPageSchema<z.ZodType<T>>>>;
