import { describe, expect, it } from 'vitest';
import { classifyError, NotFoundError, rethrowConstraintError, type ConstraintErrors } from './errors.ts';

const CONSTRAINTS: ConstraintErrors = {
  schools_name_key: 'A school with this name already exists',
  dependents_record_id_fkey: 'Record cannot be deleted because other records reference it',
  program_enrollments_one_program_per_youth: 'Youth can only be enrolled in one program at a time',
};

describe('rethrowConstraintError', () => {
  it.each([
    ['23505', 'schools_name_key'],
    ['23503', 'dependents_record_id_fkey'],
    ['23001', 'dependents_record_id_fkey'],
    ['23P01', 'program_enrollments_one_program_per_youth'],
  ])('translates %s to a 409 and preserves the database cause', (code, name) => {
    const error = Object.assign(new Error('write failed'), { code, constraint_name: name });

    expect(() => rethrowConstraintError(error, CONSTRAINTS)).toThrow(expect.objectContaining({
      status: 409, message: CONSTRAINTS[name], cause: error,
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

describe('classifyError', () => {
  it.each(['40P01', '40001'])('reports retryable %s transaction failures as a 409', code => {
    const error = Object.assign(new Error('could not serialize access'), { code });

    expect(classifyError(error)).toMatchObject({
      status: 409, message: 'The data changed while saving. Please try again.', cause: error,
    });
  });
});
