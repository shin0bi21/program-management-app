import { z } from 'zod';

/**
 * Describes one selectable reference option: its stored ID and display name.
 * @param idSchema - Schema of the option's ID, such as a domain enum.
 * @example optionSchema(taskStatusSchema) // { id: 'open', name: 'Open' }
 */
export function optionSchema<T extends z.ZodType>(idSchema: T) {
  return z.object({ id: idSchema, name: z.string() });
}
