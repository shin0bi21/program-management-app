import { useEffect, useState } from 'react';
import { screen, waitForElementToBeRemoved, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import Modal, { type ModalContentProps } from './Modal';
import useOpenModal from './hooks/useOpenModal';

it('submits once, locks the open draft while saving, and starts fresh after success', async () => {
  const user = userEvent.setup();
  let finishSave: () => void = () => {};
  const onSave = vi.fn<(name: string) => Promise<void>>().mockImplementation(() => new Promise(resolve => {
    finishSave = resolve;
  }));
  const unmountContent = vi.fn();
  const mountContent = vi.fn(() => unmountContent);
  renderWithQueryClient(<Editor onSave={onSave} mountContent={mountContent} />);

  expect(mountContent).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  expect(mountContent).toHaveBeenCalledOnce();
  const name = screen.getByRole('textbox', { name: 'Name' });
  await user.clear(name);
  await user.type(name, 'Updated');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(onSave).toHaveBeenCalledExactlyOnceWith('Updated', undefined);
  expect(name).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Dismiss messages' })).not.toBeInTheDocument();

  // Reopening while locked must not clobber the active save.
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  expect(name).toHaveValue('Updated');
  expect(name).toBeDisabled();
  expect(screen.getAllByRole('dialog')).toHaveLength(1);

  finishSave();
  await waitForElementToBeRemoved(() => screen.queryByRole('dialog'), { timeout: 2000 });
  expect(name).not.toBeInTheDocument();
  expect(unmountContent).toHaveBeenCalledOnce();
  await user.click(screen.getByRole('button', { name: 'Edit' }));

  expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Original');
  expect(mountContent).toHaveBeenCalledTimes(2);
});

it('shows the same error again on retry after dismissal and discards the draft on Escape', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn<(name: string) => Promise<void>>()
    .mockRejectedValueOnce(new Error('Name is unavailable'))
    .mockRejectedValueOnce(new Error('Name is unavailable'));
  renderWithQueryClient(<Editor onSave={onSave} />);

  await user.click(screen.getByRole('button', { name: 'Edit' }));
  const name = screen.getByRole('textbox', { name: 'Name' });
  await user.clear(name);
  await user.type(name, 'Unsaved{Enter}');

  expect(await screen.findByRole('alert')).toHaveTextContent('Name is unavailable');
  expect(name).toHaveValue('Unsaved');
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();

  await user.click(screen.getByRole('button', { name: 'Dismiss messages' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Name is unavailable');

  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Original');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('unmounts an open instance when its caller changes scope', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn<(name: string) => Promise<void>>();
  const view = renderWithQueryClient(<Editor onSave={onSave} scope="first" />);
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  const draft = screen.getByRole('textbox', { name: 'Name' });

  view.rerender(<Editor onSave={onSave} scope="second" />);

  expect(draft).not.toBeInTheDocument();
});

it('resumes the original draft and restores focus after a child closes', async () => {
  const user = userEvent.setup();
  renderWithQueryClient(<Editor onSave={vi.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  const parent = screen.getByRole('dialog', { name: 'Editor' });
  const name = within(parent).getByRole('textbox', { name: 'Name' });
  await user.clear(name);
  await user.type(name, 'Still editing');
  const handoff = within(parent).getByRole('button', { name: 'Open child' });
  await user.click(handoff);

  expect(screen.getByRole('dialog', { name: 'Child' })).toBeVisible();
  expect(parent).not.toBeVisible();
  await user.keyboard('{Escape}');

  expect(screen.queryByRole('dialog', { name: 'Child' })).not.toBeInTheDocument();
  expect(within(parent).getByRole('textbox', { name: 'Name' })).toBe(name);
  expect(name).toHaveValue('Still editing');
  expect(handoff).toHaveFocus();
});

it('keeps Save visible and disabled until the body supplies a ready form', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn<(name: string) => Promise<void>>().mockResolvedValue(undefined);
  renderWithQueryClient(<Editor onSave={onSave} waitForForm />);

  await user.click(screen.getByRole('button', { name: 'Edit' }));
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

  await user.click(screen.getByRole('button', { name: 'Load fields' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(onSave).toHaveBeenCalledExactlyOnceWith('Original', undefined);
});

it('unmounts a replaced dialog and returns focus to its original opener', async () => {
  const user = userEvent.setup();
  const unmountContent = vi.fn();
  renderWithQueryClient(<Editor onSave={vi.fn()} mountContent={() => unmountContent} />);
  const opener = screen.getByRole('button', { name: 'Edit' });
  await user.click(opener);
  const original = screen.getByRole('dialog', { name: 'Editor' });
  await user.click(within(original).getByRole('button', { name: 'Replace editor' }));

  expect(original).not.toBeInTheDocument();
  expect(unmountContent).toHaveBeenCalledOnce();
  expect(screen.getByRole('dialog', { name: 'Child' })).toBeVisible();
  await user.keyboard('{Escape}');

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
});

interface EditorProps {
  onSave: (name: string) => Promise<void>;
  mountContent?: () => () => void;
  waitForForm?: boolean;
}

function Editor({ scope, ...props }: EditorProps & { scope?: string }) {
  const openModal = useOpenModal(scope);
  return <button type="button" onClick={() => openModal(EditorModal, props)}>Edit</button>;
}

function EditorModal({ onSave, mountContent, waitForForm = false }: EditorProps) {
  useEffect(() => mountContent?.(), [mountContent]);

  return <Modal data={undefined} title="Editor" content={waitForForm ? DelayedEditorForm : EditorForm} onSave={onSave} />;
}

function EditorForm({ formId, formRef, onSave }: ModalContentProps<undefined, string>) {
  const openModal = useOpenModal();
  return <form id={formId} ref={formRef} onSubmit={event => {
    event.preventDefault();
    onSave(String(new FormData(event.currentTarget).get('name')));
  }}>
    <input aria-label="Name" name="name" defaultValue="Original" />
    <button type="button" onClick={() => openModal(ChildModal, {})}>Open child</button>
    <button type="button" onClick={() => openModal(ChildModal, {}, { replaceCurrent: true })}>Replace editor</button>
  </form>;
}

function ChildModal() {
  return <Modal data={undefined} title="Child" content={() => <p>Child content</p>} />;
}

function DelayedEditorForm(props: ModalContentProps<undefined, string>) {
  const [ready, setReady] = useState(false);

  return ready ? <EditorForm {...props} /> : <button type="button" onClick={() => setReady(true)}>Load fields</button>;
}
