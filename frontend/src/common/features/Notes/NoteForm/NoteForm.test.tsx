import type { ComponentProps } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { expect, it, vi } from 'vitest';

import NoteForm from './NoteForm';

type TestNoteProps = Omit<ComponentProps<typeof NoteForm>, 'detailsField' | 'onSubmit'> & {
  onSubmit: (values: { details: string }) => void;
};

it('reports category selection and submits the registered note text', async () => {
  const onCategoryChange = vi.fn<NonNullable<ComponentProps<typeof NoteForm>['onCategoryChange']>>();
  const onSubmit = vi.fn<TestNoteProps['onSubmit']>();
  render(<TestNote
    formId="test-note-form"
    categoryLabel="Category"
    category="general"
    categoryOptions={[
      { id: 'general', name: 'General' },
      { id: 'health', name: 'Health' },
    ]}
    savedCategory={undefined}
    onCategoryChange={onCategoryChange}
    onSubmit={onSubmit}
  />);

  fireEvent.click(screen.getByRole('combobox', { name: 'Category' }));
  fireEvent.click(screen.getByRole('option', { name: 'Health' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Note *' }), {
    target: { value: 'Updated note' },
  });
  fireEvent.submit(document.getElementById('test-note-form')!);

  expect(onCategoryChange).toHaveBeenCalledWith('health');
  await waitFor(() => expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ details: 'Updated note' }));
});

/** Exercises the shared fields using an actual registered draft. */
function TestNote({ onSubmit, ...props }: TestNoteProps) {
  const form = useForm({ defaultValues: { details: 'Current note' } });
  return <NoteForm {...props}
    detailsField={form.register('details')}
    onSubmit={form.handleSubmit(values => onSubmit(values))} />;
}
