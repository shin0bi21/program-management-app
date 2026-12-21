import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TableCellOverlay from './TableCellOverlay';

describe('TableCellOverlay', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('aligns to the column left edge when space allows and keeps identical size in view and edit modes', () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1000);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
    const cell = makeCell({ left: 200, right: 340, width: 140, top: 100, bottom: 144, height: 44 });

    const { rerender } = render(
      <TableCellOverlay anchorEl={cell} mode="view" ariaLabel="Note" onClose={vi.fn()}>
        <div>Note text</div>
      </TableCellOverlay>,
    );
    const viewDialog = screen.getByRole('dialog', { name: 'Note' });
    expect(viewDialog).toHaveStyle({ left: '200px', top: '100px', width: '140px' });

    rerender(
      <TableCellOverlay anchorEl={cell} mode="edit" ariaLabel="Note" onClose={vi.fn()}>
        <textarea defaultValue="Note text" />
      </TableCellOverlay>,
    );
    const editDialog = screen.getByRole('dialog', { name: 'Note' });
    expect(editDialog).toHaveStyle({ left: '200px', top: '100px', width: '140px' });
  });

  it('aligns to the column right edge when the cell extends past the right viewport margin', () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1000);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
    const cell = makeCell({ left: 820, right: 996, width: 176, top: 100, bottom: 144, height: 44 });

    render(
      <TableCellOverlay anchorEl={cell} mode="view" ariaLabel="Note" onClose={vi.fn()}>
        <div>Note text</div>
      </TableCellOverlay>,
    );

    expect(screen.getByRole('dialog', { name: 'Note' })).toHaveStyle({
      left: '820px',
      top: '100px',
      width: '176px',
    });
  });

  it('aligns to the cell bottom edge when expanding down would overflow the viewport', () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1000);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
    const cell = makeCell({ left: 200, right: 520, width: 320, top: 520, bottom: 564, height: 44 });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('table-cell-overlay')) {
        return rect({ left: 200, right: 520, width: 320, top: 520, bottom: 680, height: 160 });
      }
      return rect({ left: 200, right: 520, width: 320, top: 520, bottom: 564, height: 44 });
    });

    render(
      <TableCellOverlay anchorEl={cell} mode="view" ariaLabel="Note" onClose={vi.fn()}>
        <div>Tall note</div>
      </TableCellOverlay>,
    );

    expect(screen.getByRole('dialog', { name: 'Note' })).toHaveStyle({
      left: '200px',
      top: '404px',
      width: '320px',
    });
  });

  it('focuses the view overlay on open so Escape and Enter work immediately', () => {
    const onClose = vi.fn();
    const onSwitchToEditMode = vi.fn();
    const cell = makeCell({ left: 200, right: 340, width: 140, top: 100, bottom: 144, height: 44 });

    render(
      <TableCellOverlay
        anchorEl={cell}
        mode="view"
        ariaLabel="Note"
        onClose={onClose}
        onSwitchToEditMode={onSwitchToEditMode}
      >
        <div>Note text</div>
      </TableCellOverlay>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Note' });
    expect(dialog).toHaveFocus();

    fireEvent.keyDown(dialog, { key: 'Enter' });
    expect(onSwitchToEditMode).toHaveBeenCalledOnce();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledExactlyOnceWith({ restoreFocus: true });
  });

  it('dismisses view mode on outside pointerdown and ignores clicks when overlay text is selected', () => {
    const onClose = vi.fn();
    const onSwitchToEditMode = vi.fn();
    const cell = makeCell({ left: 200, right: 340, width: 140, top: 100, bottom: 144, height: 44 });

    render(
      <TableCellOverlay
        anchorEl={cell}
        mode="view"
        ariaLabel="Note"
        onClose={onClose}
        onSwitchToEditMode={onSwitchToEditMode}
      >
        <div>Note text</div>
      </TableCellOverlay>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Note' });
    const textNode = dialog.firstElementChild!.firstChild!;
    vi.spyOn(window, 'getSelection').mockReturnValue({
      isCollapsed: false,
      anchorNode: textNode,
    } as unknown as Selection);
    fireEvent.click(dialog);
    expect(onSwitchToEditMode).not.toHaveBeenCalled();

    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledExactlyOnceWith({ restoreFocus: false });
  });

  it('forwards table navigation keys only in view mode', () => {
    const onNavigate = vi.fn();
    const cell = makeCell({ left: 200, right: 340, width: 140, top: 100, bottom: 144, height: 44 });

    const { rerender } = render(
      <TableCellOverlay anchorEl={cell} mode="view" ariaLabel="Note" onClose={vi.fn()} onNavigate={onNavigate}>
        <div>Note text</div>
      </TableCellOverlay>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Note' });
    fireEvent.keyDown(dialog, { key: 'ArrowDown' });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(onNavigate).toHaveBeenNthCalledWith(1, 'ArrowDown');
    expect(onNavigate).toHaveBeenNthCalledWith(2, 'ArrowRight');

    onNavigate.mockClear();
    rerender(
      <TableCellOverlay anchorEl={cell} mode="edit" ariaLabel="Note" onClose={vi.fn()} onNavigate={onNavigate}>
        <textarea defaultValue="Note text" />
      </TableCellOverlay>,
    );
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'ArrowDown' });
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('positions below the cell and adds rounded menu styling when placement is "below"', () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1000);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
    const cell = makeCell({ left: 200, right: 360, width: 160, top: 100, bottom: 144, height: 44 });

    render(
      <TableCellOverlay anchorEl={cell} mode="edit" placement="below" ariaLabel="Category" onClose={vi.fn()}>
        <div>Options</div>
      </TableCellOverlay>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Category' });
    expect(dialog).toHaveClass('below');
    expect(dialog).toHaveStyle({ left: '200px', top: '144px', width: '160px' });
  });
});

function makeCell(bounds: { left: number; right: number; width: number; top: number; bottom: number; height: number }) {
  const cell = document.createElement('td');
  cell.getBoundingClientRect = () => rect(bounds);
  document.body.append(cell);
  return cell;
}

function rect(bounds: { left: number; right: number; width: number; top: number; bottom: number; height: number }): DOMRect {
  return {
    ...bounds,
    x: bounds.left,
    y: bounds.top,
    toJSON: () => bounds,
  };
}
