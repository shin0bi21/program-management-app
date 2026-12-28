import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';

import type { YouthProfileNote } from '../../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import ProfileNoteDetailsModal from './ProfileNoteDetailsModal';

const note: YouthProfileNote = {
  id: 'note-1',
  youthId: 'youth-1',
  category: 'preference',
  categoryLabel: 'Preference',
  details: 'Prefers written instructions.',
  createdAt: '2026-08-19T12:00:00.000Z',
  createdBy: 'Admin User',
};

it('shows the saved note without edit or delete actions', () => {
  renderOpenModal(ProfileNoteDetailsModal, note);

  const details = within(screen.getByRole('dialog', { name: 'Profile Note' }));
  expect(details.getByText(note.details)).toBeInTheDocument();
  expect(details.queryByRole('button', { name: /edit|delete/i })).not.toBeInTheDocument();
});
