import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import NoteList from './NoteList';

const note = {
  id: 'note-1',
  category: 'health',
  categoryLabel: 'Health',
  details: 'Carries an inhaler.',
  createdAt: '2026-08-19T17:00:00.000Z',
  createdBy: 'Admin User',
};
const props = { noteLabel: 'profile note', emptyMessage: 'No profile notes recorded.' };

describe('NoteList', () => {
  it('shows notes in full under the date they were written', () => {
    render(<NoteList {...props} notes={[
      note,
      { ...note, id: 'note-2', details: 'Prefers mornings.' },
      { ...note, id: 'note-3', details: 'Met guardian.', createdAt: '2026-08-12T17:00:00.000Z' },
    ]} />);

    const latest = within(screen.getByRole('region', { name: 'Aug 19, 2026' }));
    expect(latest.getAllByRole('article')).toHaveLength(2);
    expect(latest.getByText('Carries an inhaler.')).toBeInTheDocument();
    expect(latest.getByText('Prefers mornings.')).toBeInTheDocument();
    expect(latest.getAllByText('Admin User')).toHaveLength(2);
    expect(within(screen.getByRole('region', { name: 'Aug 12, 2026' })).getByText('Met guardian.')).toBeInTheDocument();
  });

  it('passes the chosen note to Edit and Delete', () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(<NoteList {...props} notes={[note]} onEdit={onEdit} onDelete={onDelete} />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit profile note' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete profile note' }));

    expect(onEdit).toHaveBeenCalledExactlyOnceWith(note);
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(note);
  });

  it('leaves out the author when it is not needed', () => {
    render(<NoteList {...props} notes={[note]} showAuthor={false} />);

    expect(screen.getByText(note.details)).toBeInTheDocument();
    expect(screen.queryByText(note.createdBy)).not.toBeInTheDocument();
  });

  it('shows the empty message without notes', () => {
    render(<NoteList {...props} notes={[]} />);

    expect(screen.getByText('No profile notes recorded.')).toBeInTheDocument();
  });
});
