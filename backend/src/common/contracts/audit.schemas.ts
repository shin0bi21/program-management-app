import { z } from 'zod';

/** One save that changed a record, with the old and new value of each field it changed. */
const auditEditSchema = z.object({
  id: z.string(),
  action: z.enum(['create', 'edit']),
  createdAt: z.string(),
  createdBy: z.string(),
  changes: z.array(z.object({
    table: z.string(),
    field: z.string(),
    old: z.string().nullable(),
    new: z.string().nullable(),
  })),
});

/** Every feature's `/:id/audit` read: one record's edits, newest first. */
export const auditQuerySchema = {
  params: z.object({ id: z.string().uuid('Invalid record ID') }),
  response: { 200: z.array(auditEditSchema) },
};

export type AuditEdit = z.infer<typeof auditEditSchema>;
