import { describe, expect, it } from 'vitest';
import { NotFoundError, rethrowConstraintError, type ConstraintErrors } from './errors.ts';

const CONSTRAINTS: ConstraintErrors = {
  schools_name_key: {
    status: 409,
    message: 'A school with this name already exists',
  },
  notes_lead_id_fkey: {
    status: 404,
    message: 'Lead not found',
  },
  dependents_record_id_fkey: {
    status: 409,
    message: 'Record cannot be deleted because other records reference it',
  },
};

describe('rethrowConstraintError', () => {
  it.each([
    ['23505', 'schools_name_key'],
    ['23503', 'notes_lead_id_fkey'],
    ['23001', 'dependents_record_id_fkey'],
  ])('translates %s and preserves the database cause', (code, name) => {
    const error = Object.assign(new Error('write failed'), { code, constraint_name: name });

    expect(() => rethrowConstraintError(error, CONSTRAINTS)).toThrow(expect.objectContaining({
      ...CONSTRAINTS[name], cause: error,
    }));
  });

  it.each([
    Object.assign(new Error('other constraint'), { code: '23505', constraint_name: 'other_key' }),
    Object.assign(new Error('other code'), { code: '40001', constraint_name: 'schools_name_key' }),
    Object.assign(new NotFoundError('School not found'), { code: '23505', constraint_name: 'schools_name_key' }),
  ])('rethrows an unmapped failure unchanged', async error => {
    await expect(async () => rethrowConstraintError(error, CONSTRAINTS)).rejects.toBe(error);
  });
});
