import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import useSchoolModal from './hooks/useSchoolModal';
import type { SchoolSelection } from './types';
import { deleteSchool, setSchool } from './api/schoolModal.api';
import { referenceDataKeys } from '../referenceData/hooks/useReferenceData';
import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';

vi.mock('./api/schoolModal.api', () => ({ deleteSchool: vi.fn(), setSchool: vi.fn() }));

const school = { id: 'school-1', name: 'Central High' };

describe('SchoolModal', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(setSchool).mockResolvedValue(school);
    vi.mocked(deleteSchool).mockResolvedValue();
  });

  it('creates a school, reconciles the returned record, selects it', async () => {
    const onChange = vi.fn<SchoolSelection['onChange']>();
    const { queryClient } = render(<SchoolSelector onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByLabelText('School Name *'), { target: { value: 'Entered name' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(school.id));
    expect(setSchool).toHaveBeenCalledWith({ name: 'Entered name' }, undefined);
    expect(queryClient.getQueryData(referenceDataKeys.schools)).toEqual([school]);
  });

  it('initializes editing and updates the school without changing the selection', async () => {
    const onChange = vi.fn<SchoolSelection['onChange']>();
    const saved = { ...school, name: 'Central Academy' };
    vi.mocked(setSchool).mockResolvedValue(saved);
    const { queryClient } = render(<SchoolSelector schoolId="other" onChange={onChange} />);
    queryClient.setQueryData(referenceDataKeys.schools, [school]);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('School Name *')).toHaveValue(school.name);
    fireEvent.change(screen.getByLabelText('School Name *'), { target: { value: 'Central Academy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(queryClient.getQueryData(referenceDataKeys.schools)).toEqual([saved]));
    expect(setSchool).toHaveBeenCalledWith({ name: 'Central Academy' }, school.id);
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([school.id, 'other'])('clears a deleted school only when selected (%s)', async schoolId => {
    const onChange = vi.fn<SchoolSelection['onChange']>();
    const { queryClient } = render(<SchoolSelector schoolId={schoolId} onChange={onChange} />);
    queryClient.setQueryData(referenceDataKeys.schools, [school]);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(queryClient.getQueryData(referenceDataKeys.schools)).toEqual([]));
    expect(deleteSchool).toHaveBeenCalledWith(school.id);
    expect(onChange.mock.calls).toEqual(schoolId === school.id ? [['']] : []);
  });

  it('leaves the school cache and selector unchanged when the write fails', async () => {
    vi.mocked(setSchool).mockRejectedValueOnce(new Error('network failed'));
    const onChange = vi.fn<SchoolSelection['onChange']>();
    const { queryClient } = render(<SchoolSelector onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByLabelText('School Name *'), { target: { value: 'Central High' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('network failed');
    expect(queryClient.getQueryData(referenceDataKeys.schools)).toBeUndefined();
    expect(onChange).not.toHaveBeenCalled();
  });
});

/**
 * Connects a selector's target owner to the mounted school form.
 * @param props - Current selector value and its saved-selection callback.
 * @example <SchoolSelector schoolId={school.id} onChange={selectSchool} />
 */
function SchoolSelector({ schoolId = '', onChange }: { schoolId?: string; onChange: SchoolSelection['onChange'] }) {
  const manageSchool = useSchoolModal();
  const selection = { schoolId, onChange };
  return <>
    <button onClick={() => manageSchool({ type: 'add' }, selection)}>Add</button>
    <button onClick={() => manageSchool({ type: 'edit', school }, selection)}>Edit</button>
    <button onClick={() => manageSchool({ type: 'delete', school }, selection)}>Delete</button>
  </>;
}
