import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import ProfileNoteModal from './ProfileNoteModal';

describe('ProfileNoteModal', () => {
  it('renders and updates the shared category selector', () => {
    render(<ProfileNoteModal onClose={vi.fn()} onSave={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Category' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Health' }));
    fireEvent.change(screen.getByLabelText('Note *'), { target: { value: 'Allergy plan' } });
    expect(screen.getByRole('button', { name: 'Category' })).toHaveTextContent('Health');
    expect(screen.getByLabelText('Note *')).toHaveValue('Allergy plan');
  });
});
