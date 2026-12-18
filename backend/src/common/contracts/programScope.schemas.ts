import { z } from 'zod';

/** Limits a program lookup to the programs available under the assignment policy. */
export const programScopeSchema = z.literal('assigned');

export type ProgramScope = z.infer<typeof programScopeSchema>;
