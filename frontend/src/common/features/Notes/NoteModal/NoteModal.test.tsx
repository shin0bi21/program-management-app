import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useForm } from 'react-hook-form';
import type { ComponentProps } from 'react';
import NoteModal from './NoteModal';

type TestNoteProps = Omit<ComponentProps<typeof NoteModal>, 'detailsField' | 'onSubmit'> & {
  onSubmit: (values: { details: string }) => void;
};

describe('NoteModal', () => {
  it('owns the shared category and required-note form wiring', async () => {
    const onCategoryChange = vi.fn<NonNullable<ComponentProps<typeof NoteModal>['onCategoryChange']>>();
    const onSubmit = vi.fn<TestNoteProps['onSubmit']>();

    render(<TestNote
      title="Add Note"
      formId="test-note-form"
      categoryLabel="Category"
      category="general"
      categoryOptions={[
        { id: 'general', name: 'General' },
        { id: 'health', name: 'Health' },
      ]}
      save={{ status: 'idle', error: null }}
      onCategoryChange={onCategoryChange}
      onSubmit={onSubmit}
      onClose={vi.fn()}
    />);

    fireEvent.click(screen.getByRole('button', { name: 'Category' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Health' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Note *' }), {
      target: { value: 'Updated note' },
    });
    fireEvent.submit(document.getElementById('test-note-form')!);

    expect(onCategoryChange).toHaveBeenCalledWith('health');
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ details: 'Updated note' }, expect.anything()));
  });
});

/** Mounts the shared modal with a real registered note field. @example <TestNote {...props} /> */
function TestNote({ onSubmit, ...props }: TestNoteProps) {
  const { register, handleSubmit } = useForm({ defaultValues: { details: 'Current note' } });
  return <NoteModal {...props} detailsField={register('details')} onSubmit={handleSubmit(onSubmit)} />;
}
