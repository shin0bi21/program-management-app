import { fireEvent, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import type { YouthProfileNote } from '../../../../../../backend/src/features/youth/contracts/youthProfileNote.schemas';
import { renderOpenModal } from '../../../../tests/queryClientTestUtils';
import ProfileNoteDetailsModal from './ProfileNoteDetailsModal';

const note: YouthProfileNote = {
  id: 'note-1',
  youthId: 'youth-1',
  category: 'preference',
  details: 'Prefers written instructions.',
  createdAt: '2026-08-19T12:00:00.000Z',
  createdBy: 'Admin User',
};

it('shows the saved note and opens its editor without a delete action in details', () => {
  renderOpenModal(ProfileNoteDetailsModal, { note, editor: { note, onSave: vi.fn() } });

  const details = screen.getByRole('dialog', { name: 'Profile Note' });
  expect(within(details).getByText(note.details)).toBeInTheDocument();
  expect(within(details).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  fireEvent.click(within(details).getByRole('button', { name: 'Edit' }));

  const editor = screen.getByRole('dialog', { name: 'Edit Profile Note' });
  expect(within(editor).getByRole('textbox', { name: 'Note *' })).toHaveValue(note.details);
});
