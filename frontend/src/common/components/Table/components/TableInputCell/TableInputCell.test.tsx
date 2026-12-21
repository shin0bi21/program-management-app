import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TableCellEditorContext } from '../../Table.types';
import { TableInputEditor, TableInputOverlay, TableInputPreview } from './TableInputCell';

function makeContext(): TableCellEditorContext<unknown> {
  return {
    row: {},
    disabled: false,
    commit: vi.fn(async (save: () => Promise<void>) => {
      await save();
      return true;
    }),
    cancel: vi.fn(),
    setError: vi.fn(),
  };
}

describe('TableInputCell', () => {
  it('collapses newlines in the preview and preserves them in the overlay', () => {
    const { container } = render(<>
      <TableInputPreview value={'Line one\n\nLine two\r\nLine three'} />
      <TableInputOverlay value={'Line one\nLine two'} />
    </>);

    expect(container.querySelector('.table-input-preview')?.textContent).toBe('Line one Line two Line three');
    expect(container.querySelector('.table-input-overlay')?.textContent).toBe('Line one\nLine two');
  });

  it('uses a textarea for type="text" with Shift+Enter newline and Enter commit', async () => {
    const context = makeContext();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <TableInputEditor
        type="text"
        context={context}
        ariaLabel="Edit note"
        value="Initial"
        onSave={onSave}
      />,
    );

    const textarea = screen.getByRole('textbox', { name: 'Edit note' });
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea).toHaveFocus();

    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: true });
    expect(context.commit).not.toHaveBeenCalled();

    fireEvent.change(textarea, { target: { value: 'Updated' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith('Updated'));
    expect(context.commit).toHaveBeenCalledWith(expect.any(Function), { restoreFocus: true });
  });

  it('uses an input for type="number", validates synchronously, and auto-commits on blur', async () => {
    const context = makeContext();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <TableInputEditor
        type="number"
        step="any"
        context={context}
        ariaLabel="Edit hours"
        value="2"
        validate={val => !val.trim() ? 'Enter a valid number.' : null}
        onSave={onSave}
      />,
    );

    const input = screen.getByRole('spinbutton', { name: 'Edit hours' });
    expect(input.tagName).toBe('INPUT');
    expect(input).toHaveFocus();

    fireEvent.change(input, { target: { value: '' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(context.setError).toHaveBeenCalledWith('Enter a valid number.');
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '3.5' } });
    fireEvent.blur(input);
    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith('3.5'));
    expect(context.commit).toHaveBeenCalledWith(expect.any(Function), { restoreFocus: false });
  });

  it('cancels on Escape and skips re-committing a failed draft on blur until edited', async () => {
    const context = makeContext();
    context.commit = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <TableInputEditor
        type="date"
        context={context}
        ariaLabel="Edit date"
        value="2026-08-19"
        onSave={onSave}
      />,
    );

    const input = screen.getByLabelText('Edit date');
    fireEvent.change(input, { target: { value: '2026-08-20' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(context.commit).toHaveBeenCalledTimes(1));

    fireEvent.blur(input);
    expect(context.commit).toHaveBeenCalledTimes(1);

    fireEvent.change(input, { target: { value: '2026-08-21' } });
    expect(context.setError).toHaveBeenCalledWith(null);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(context.cancel).toHaveBeenCalledOnce();
    fireEvent.blur(input);
    expect(context.commit).toHaveBeenCalledTimes(1);
  });
});
