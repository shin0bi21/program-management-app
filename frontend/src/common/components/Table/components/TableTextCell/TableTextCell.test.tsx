import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../../../http/errors';
import { TableTextAreaEditor, TableTextOverlay, TableTextPreview } from './TableTextCell';

describe('TableTextCell', () => {
  it('collapses newlines in the single-line preview and preserves them in the overlay', () => {
    const { container } = render(<>
      <TableTextPreview value={'Line one\n\nLine two\r\nLine three'} />
      <TableTextOverlay value={'Line one\nLine two'} />
    </>);

    expect(screen.getByText('Line one Line two Line three')).toHaveClass('table-text-preview');
    expect(container.querySelector('.table-text-overlay')?.textContent).toBe('Line one\nLine two');
  });

  it('saves on Enter, inserts a newline on Shift+Enter, and restores focus after Enter save', async () => {
    const onSave = vi.fn<(value: string) => Promise<void>>().mockResolvedValue(undefined);
    const onClose = vi.fn<(options?: { restoreFocus?: boolean }) => void>();
    render(<TableTextAreaEditor ariaLabel="Edit note" value="Initial" onSave={onSave} onClose={onClose} />);

    const textarea = screen.getByRole('textbox', { name: 'Edit note' });
    expect(textarea).toHaveFocus();

    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: true });
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(textarea, { target: { value: 'Updated' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });

    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith('Updated'));
    await waitFor(() => expect(onClose).toHaveBeenCalledExactlyOnceWith({ restoreFocus: true }));
  });

  it('auto-saves on blur without requesting focus restoration', async () => {
    const onSave = vi.fn<(value: string) => Promise<void>>().mockResolvedValue(undefined);
    const onClose = vi.fn<(options?: { restoreFocus?: boolean }) => void>();
    render(<TableTextAreaEditor ariaLabel="Edit note" value="Initial" onSave={onSave} onClose={onClose} />);

    const textarea = screen.getByRole('textbox', { name: 'Edit note' });
    fireEvent.change(textarea, { target: { value: 'Saved on blur' } });
    fireEvent.blur(textarea);

    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith('Saved on blur'));
    await waitFor(() => expect(onClose).toHaveBeenCalledExactlyOnceWith({ restoreFocus: false }));
  });

  it('cancels on Escape without saving', () => {
    const onSave = vi.fn<(value: string) => Promise<void>>();
    const onClose = vi.fn<(options?: { restoreFocus?: boolean }) => void>();
    render(<TableTextAreaEditor ariaLabel="Edit note" value="Initial" onSave={onSave} onClose={onClose} />);

    const textarea = screen.getByRole('textbox', { name: 'Edit note' });
    fireEvent.change(textarea, { target: { value: 'Discarded' } });
    fireEvent.keyDown(textarea, { key: 'Escape' });

    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledExactlyOnceWith({ restoreFocus: true });

    fireEvent.blur(textarea);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('keeps the draft open with an inline error when save fails and retries only after editing', async () => {
    const onSave = vi.fn<(value: string) => Promise<void>>()
      .mockRejectedValueOnce(new ApiError(400, 'Validation failed', [{ field: 'note', message: 'Note is required' }]))
      .mockResolvedValueOnce(undefined);
    const onClose = vi.fn<(options?: { restoreFocus?: boolean }) => void>();
    render(<TableTextAreaEditor ariaLabel="Edit note" value="Initial" onSave={onSave} onClose={onClose} />);

    const textarea = screen.getByRole('textbox', { name: 'Edit note' });
    fireEvent.change(textarea, { target: { value: '   ' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });

    expect(await screen.findByRole('alert')).toHaveTextContent('Note is required');
    expect(textarea).toHaveValue('   ');
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.blur(textarea);
    expect(onSave).toHaveBeenCalledTimes(1);

    fireEvent.change(textarea, { target: { value: 'Fixed note' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });

    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith('Fixed note'));
    await waitFor(() => expect(onClose).toHaveBeenCalledExactlyOnceWith({ restoreFocus: true }));
  });

  it('shows safe fallback copy for 5xx and unexpected errors without leaking diagnostics', async () => {
    const onSave = vi.fn<(value: string) => Promise<void>>()
      .mockRejectedValueOnce(new ApiError(500, 'postgres://internal-host boom'))
      .mockRejectedValueOnce(new Error('raw stack detail'));
    const onClose = vi.fn<(options?: { restoreFocus?: boolean }) => void>();
    render(<TableTextAreaEditor ariaLabel="Edit note" value="Initial" onSave={onSave} onClose={onClose} />);

    const textarea = screen.getByRole('textbox', { name: 'Edit note' });
    fireEvent.change(textarea, { target: { value: 'Try one' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Unable to save changes. Please try again.');
    expect(alert).not.toHaveTextContent('postgres');

    fireEvent.change(textarea, { target: { value: 'Try two' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to save changes. Please try again.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('raw stack');
  });

  it('does not close again when an in-flight save settles after Escape', async () => {
    let resolveSave!: () => void;
    const onSave = vi.fn<(value: string) => Promise<void>>(
      () => new Promise(resolve => { resolveSave = resolve; }),
    );
    const onClose = vi.fn<(options?: { restoreFocus?: boolean }) => void>();
    render(<TableTextAreaEditor ariaLabel="Edit note" value="Initial" onSave={onSave} onClose={onClose} />);

    const textarea = screen.getByRole('textbox', { name: 'Edit note' });
    fireEvent.change(textarea, { target: { value: 'Pending' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    fireEvent.keyDown(textarea, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    resolveSave();
    await Promise.resolve();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
