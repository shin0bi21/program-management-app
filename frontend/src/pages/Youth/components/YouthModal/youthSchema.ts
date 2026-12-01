import { z } from 'zod';
import { contactRelationships } from '../../../../common/types/contact';
import { outreachFormSchema } from '../../../../common/features/OutreachForm/outreachFormSchema';

const contacts = z.array(z.object({
  id: z.string(),
  phoneNumber: z.string(),
  type: z.enum(contactRelationships),
}));

export const youthSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(120, 'First name is too long'),
  lastName: z.string().trim().min(1, 'Last name is required').max(120, 'Last name is too long'),
  email: z.union([z.literal(''), z.string().email('Invalid email address')]),
  dateOfBirth: z.union([z.literal(''), outreachFormSchema.shape.dateOfBirth]),
  schoolId: z.string(),
  addresses: z.array(z.object({
    id: z.string().optional(),
    address: z.string().trim(),
  }).refine(address => !address.id || address.address.length > 0, {
    message: 'Street address is required',
    path: ['address'],
  })),
  contacts,
});

export type YouthFormData = z.infer<typeof youthSchema>;

export const youthContactSchema = z.object({
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  dateOfBirth: z.string(),
  schoolId: z.string(),
  addresses: z.array(z.object({
    id: z.string().optional(),
    address: z.string(),
  })),
  contacts,
});
