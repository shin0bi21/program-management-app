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

/** A record's edits, newest first, as every audit read returns them. */
export const auditEditsSchema = z.array(auditEditSchema);

export type AuditEdit = z.infer<typeof auditEditSchema>;
