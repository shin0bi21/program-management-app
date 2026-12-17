import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../../../../http/errors';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import { submitPublicLead } from '../../../api/publicHomepage.api';
import { useSignupSection } from './useSignupSection';

vi.mock('../../../api/publicHomepage.api', () => ({ submitPublicLead: vi.fn() }));

describe('useSignupSection', () => {
  it('returns server field errors to their fields without completing the form', async () => {
    vi.mocked(submitPublicLead).mockRejectedValue(new ApiError(422, 'Validation failed', [
      { field: 'body.school', message: 'School is not recognized' },
      { field: 'body.unknown', message: 'Ignored' },
    ]));
    const onSuccess = vi.fn<Parameters<typeof useSignupSection>[0]>();
    const { result } = renderHook(() => useSignupSection(onSuccess), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    await act(() => result.current.save.mutateAsync({
      youthFirstName: 'Jamie',
      youthLastName: 'Test',
      dateOfBirth: `${new Date().getFullYear() - 14}-01-01`,
      school: 'Westview',
      submittedByRole: 'guardian',
      contactPhoneNumber: '519-555-0100',
      contactRelationship: 'guardian',
      discoverySource: 'online',
      notes: null,
      website: '',
    }).catch(() => undefined));

    expect(result.current.errors.school?.message).toBe('School is not recognized');
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
