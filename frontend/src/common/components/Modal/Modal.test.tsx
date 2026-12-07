// Scope: verifies Modal-owned dismissal, submission feedback messages, built-in form footer, nested-dialog coordination, and delayed-success closure.
import type { ComponentProps } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Modal from './Modal';

describe('Modal submission feedback', () => {
  it.each([
    ['submitting', 'Saving task…', 'status'],
    ['error', 'Could not save task.', 'alert'],
  ] as const)('shows the message for %s', (status, message, role) => {
    render(
      <Modal
        isOpen
        onClose={vi.fn()}
        title="Task"
        status={status}
        statusMessages={{ submitting: 'Saving task…', error: 'Could not save task.' }}
        successDelay={0}
      >
        Content
      </Modal>,
    );

    expect(screen.getByRole(role)).toHaveTextContent(message);
  });

  it.each([
    ['add', 'Added successfully.'],
    ['update', 'Updated successfully.'],
    ['delete', 'Deleted successfully.'],
  ] as const)('shows the standard success message for %s', (action, message) => {
    render(<Modal isOpen onClose={vi.fn()} title="Task" status="success" action={action} successDelay={0}>Content</Modal>);

    expect(screen.getByRole('status')).toHaveTextContent(message);
  });

  it('prefers a custom success message over the standard action message', () => {
    render(
      <Modal
        isOpen
        onClose={vi.fn()}
        title="Account"
        status="success"
        action="add"
        statusMessages={{ success: 'Invitation sent!' }}
        successDelay={0}
      >
        Content
      </Modal>,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Invitation sent!');
  });
});


describe('Modal success lifecycle', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('closes 1000 ms after success by default', () => {
    const onClose = vi.fn<ComponentProps<typeof Modal>['onClose']>();
    const { rerender } = render(
      <Modal isOpen onClose={onClose} title="Save" status="submitting">
        Content
      </Modal>,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Submitting...');
    act(() => vi.advanceTimersByTime(2000));
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <Modal isOpen onClose={onClose} title="Save" status="success">
        Content
      </Modal>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Success!');
    act(() => vi.advanceTimersByTime(999));
    expect(onClose).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('allows disabling automatic closure with a zero delay', () => {
    const onClose = vi.fn<ComponentProps<typeof Modal>['onClose']>();
    render(
      <Modal isOpen onClose={onClose} title="Saved" status="success" successDelay={0}>
        Content
      </Modal>,
    );

    act(() => vi.runAllTimers());

    expect(onClose).not.toHaveBeenCalled();
  });

  it('starts a fresh success delay on each opening and cancels it while closed', () => {
    const onClose = vi.fn<ComponentProps<typeof Modal>['onClose']>();
    const { rerender } = render(
      <Modal isOpen={false} onClose={onClose} title="Saved" status="success" successDelay={500}>
        Content
      </Modal>,
    );

    act(() => vi.advanceTimersByTime(1000));
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <Modal isOpen onClose={onClose} title="Saved" status="success" successDelay={500}>
        Content
      </Modal>,
    );
    act(() => vi.advanceTimersByTime(250));
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <Modal isOpen={false} onClose={onClose} title="Saved" status="success" successDelay={500}>
        Content
      </Modal>,
    );
    act(() => vi.advanceTimersByTime(1000));
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <Modal isOpen onClose={onClose} title="Saved" status="success" successDelay={500}>
        Content
      </Modal>,
    );
    act(() => vi.advanceTimersByTime(499));
    expect(onClose).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(onClose).toHaveBeenCalledOnce();

    act(() => vi.advanceTimersByTime(1000));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes once through the latest callback after the success delay', () => {
    const firstClose = vi.fn<ComponentProps<typeof Modal>['onClose']>();
    const latestClose = vi.fn<ComponentProps<typeof Modal>['onClose']>();
    const { rerender } = render(
      <Modal isOpen onClose={firstClose} title="Saved" status="success" successDelay={500}>
        Content
      </Modal>,
    );

    rerender(
      <Modal isOpen onClose={latestClose} title="Saved" status="success" successDelay={500}>
        Content
      </Modal>,
    );
    act(() => vi.advanceTimersByTime(499));

    expect(latestClose).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));

    expect(firstClose).not.toHaveBeenCalled();
    expect(latestClose).toHaveBeenCalledOnce();
  });

  it('cancels delayed closure when success ends or the modal unmounts', () => {
    const onClose = vi.fn<ComponentProps<typeof Modal>['onClose']>();
    const { rerender, unmount } = render(
      <Modal isOpen onClose={onClose} title="Saved" status="success" successDelay={500}>
        Content
      </Modal>,
    );

    rerender(
      <Modal isOpen onClose={onClose} title="Saved" status="idle" successDelay={500}>
        Content
      </Modal>,
    );
    act(() => vi.advanceTimersByTime(500));
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <Modal isOpen onClose={onClose} title="Saved" status="success" successDelay={500}>
        Content
      </Modal>,
    );
    unmount();
    act(() => vi.runAllTimers());
    expect(onClose).not.toHaveBeenCalled();
  });

  it('supports a non-dismissible dialog without losing shared dialog semantics', () => {
    render(
      <Modal isOpen onClose={vi.fn()} title="Session expired" dismissible={false}>
        Sign in again
      </Modal>,
    );

    expect(screen.getByRole('dialog', { name: 'Session expired' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
  });
});

describe('Modal Escape ownership', () => {
  it.each(['idle', 'submitting'] as const)('contains child-modal Escape during %s', status => {
    const onParentClose = vi.fn<ComponentProps<typeof Modal>['onClose']>();
    const onChildClose = vi.fn<ComponentProps<typeof Modal>['onClose']>();
    render(<Modal isOpen title="Parent" onClose={onParentClose}>
      <Modal isOpen title="Child" onClose={onChildClose} status={status} successDelay={0}>
        <input aria-label="Child name" />
      </Modal>
    </Modal>);

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Child name' }), { key: 'Escape' });

    expect(onParentClose).not.toHaveBeenCalled();
    expect(onChildClose).toHaveBeenCalledTimes(status === 'idle' ? 1 : 0);
  });

  it('ignores keys outside the dialog and retains explicit dismissal guards', () => {
    const onClose = vi.fn<ComponentProps<typeof Modal>['onClose']>();
    const { rerender } = render(<Modal isOpen title="Editor" onClose={onClose}>Content</Modal>);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    rerender(<Modal isOpen title="Editor" onClose={onClose} disableClose>Content</Modal>);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    rerender(<Modal isOpen title="Editor" onClose={onClose} dismissible={false}>Content</Modal>);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('Modal form footer', () => {
  it('connects the submit button to its form and closes from Cancel', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn<ComponentProps<typeof Modal>['onClose']>();

    render(
      <Modal isOpen title="Edit item" formId="example-form" onClose={onClose}>
        <form id="example-form" />
      </Modal>,
    );

    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('form', 'example-form');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('disables both actions while a submission is in progress or complete', () => {
    const { rerender } = render(
      <Modal isOpen title="Edit item" formId="example-form" status="submitting" onClose={vi.fn()}>
        <form id="example-form" />
      </Modal>,
    );

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    rerender(
      <Modal isOpen title="Edit item" formId="example-form" status="success" successDelay={0} onClose={vi.fn()}>
        <form id="example-form" />
      </Modal>,
    );

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('can disable only submit for form-specific validation', () => {
    render(
      <Modal isOpen title="Edit item" formId="example-form" submitDisabled onClose={vi.fn()}>
        <form id="example-form" />
      </Modal>,
    );

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});
