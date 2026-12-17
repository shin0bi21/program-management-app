import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SchoolModal from './SchoolModal';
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

  it('creates a school, reconciles the returned record, selects it, and closes', async () => {
    const onChange = vi.fn<SchoolSelection['onChange']>();
    const { queryClient } = render(<SchoolSelector onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByLabelText('School Name *'), { target: { value: 'Entered name' } });
    fireEvent.submit(document.getElementById('school-action-form')!);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(setSchool).toHaveBeenCalledWith({ name: 'Entered name' }, undefined);
    expect(queryClient.getQueryData(referenceDataKeys.schools)).toEqual([school]);
    expect(onChange).toHaveBeenCalledWith(school.id);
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
    fireEvent.submit(document.getElementById('school-action-form')!);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(setSchool).toHaveBeenCalledWith({ name: 'Central Academy' }, school.id);
    expect(queryClient.getQueryData(referenceDataKeys.schools)).toEqual([saved]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([school.id, 'other'])('clears a deleted school only when selected (%s)', async schoolId => {
    const onChange = vi.fn<SchoolSelection['onChange']>();
    const { queryClient } = render(<SchoolSelector schoolId={schoolId} onChange={onChange} />);
    queryClient.setQueryData(referenceDataKeys.schools, [school]);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleteSchool).toHaveBeenCalledWith(school.id);
    expect(queryClient.getQueryData(referenceDataKeys.schools)).toEqual([]);
    expect(onChange.mock.calls).toEqual(schoolId === school.id ? [['']] : []);
  });

  it('preserves the draft after failure and allows retry', async () => {
    vi.mocked(setSchool).mockRejectedValueOnce(new Error('network failed'));
    const onChange = vi.fn<SchoolSelection['onChange']>();
    const { queryClient } = render(<SchoolSelector onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByLabelText('School Name *'), { target: { value: 'Central High' } });
    fireEvent.submit(document.getElementById('school-action-form')!);

    expect(await screen.findByRole('alert')).toHaveTextContent('network failed');
    expect(screen.getByLabelText('School Name *')).toHaveValue('Central High');
    expect(queryClient.getQueryData(referenceDataKeys.schools)).toBeUndefined();
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.submit(document.getElementById('school-action-form')!);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onChange).toHaveBeenCalledWith(school.id);
  });

  it('discards the cancelled draft and callback before another form opens it', async () => {
    const previousChange = vi.fn<SchoolSelection['onChange']>();
    const nextChange = vi.fn<SchoolSelection['onChange']>();
    const view = render(<SchoolSelector schoolId={school.id} onChange={previousChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('School Name *'), { target: { value: 'Unsaved name' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(setSchool).not.toHaveBeenCalled();

    view.rerender(<SchoolSelector onChange={nextChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByLabelText('School Name *')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('School Name *'), { target: { value: 'New school' } });
    fireEvent.submit(document.getElementById('school-action-form')!);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(previousChange).not.toHaveBeenCalled();
    expect(nextChange).toHaveBeenCalledWith(school.id);
  });
});

/**
 * Connects a selector's target owner to the mounted school form.
 * @param props - Current selector value and its saved-selection callback.
 * @example <SchoolSelector schoolId={school.id} onChange={selectSchool} />
 */
function SchoolSelector({ schoolId = '', onChange }: { schoolId?: string; onChange: SchoolSelection['onChange'] }) {
  const schoolModal = useSchoolModal();
  const selection = { schoolId, onChange };
  return <>
    <button onClick={() => schoolModal.open({ type: 'add' }, selection)}>Add</button>
    <button onClick={() => schoolModal.open({ type: 'edit', school }, selection)}>Edit</button>
    <button onClick={() => schoolModal.open({ type: 'delete', school }, selection)}>Delete</button>
    <SchoolModal
      session={schoolModal.session}
      onClose={schoolModal.close}
      onSave={schoolModal.save}
      onDelete={schoolModal.remove}
    />
  </>;
}
