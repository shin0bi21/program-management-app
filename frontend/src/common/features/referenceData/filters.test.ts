// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cycleFilter, programFilter, schoolFilter, staffFilter } from './filters';

describe('referenceData filterDefinitions', () => {
  it('maps reference data collections and optional leading choices into filter categories', () => {
    expect(programFilter([{ id: 'p-1', title: 'Soft Skills' }], [{ id: 'general', label: 'General' }])).toEqual({
      id: 'programIds',
      label: 'Program',
      options: [{ id: 'general', label: 'General' }, { id: 'p-1', label: 'Soft Skills' }],
    });
    expect(cycleFilter([{ id: 'c-1', title: 'Fall 2026' }])).toEqual({
      id: 'cycleIds',
      label: 'Cycle',
      options: [{ id: 'c-1', label: 'Fall 2026' }],
    });
    expect(staffFilter([{ id: 's-1', name: 'Zoe Wilson' }])).toEqual({
      id: 'staffIds',
      label: 'Staff',
      options: [{ id: 's-1', label: 'Zoe Wilson' }],
    });
    expect(schoolFilter(undefined)).toEqual({
      id: 'schoolIds',
      label: 'School',
      options: [],
    });
  });
});
