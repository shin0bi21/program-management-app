import { z } from 'zod';

/** Relationship of a contact to the youth, shared by lead intake and youth contacts. */
export const contactRelationshipSchema = z.enum(['parent', 'sibling', 'guardian'], { error: 'Contact relationship is required' });
export type ContactRelationship = z.infer<typeof contactRelationshipSchema>;

/** Mirrors the user_credentials email check, so every accepted email can be stored. */
export const emailSchema = z.string()
  .trim()
  .max(255, 'Email is too long')
  .regex(/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/, 'Invalid email format');

/**
 * Mirrors the contacts phone check; leads use it too because signing a lead up copies its phone into contacts.
 * The pattern also keeps numbers within both phone columns' lengths.
 */
export const phoneNumberSchema = z.string()
  .trim()
  .min(1, 'Contact phone number is required')
  .regex(/^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,9}$/, 'Enter a valid phone number');
