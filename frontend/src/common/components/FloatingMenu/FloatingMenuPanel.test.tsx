import { createRef, type ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import FloatingMenuPanel from './FloatingMenuPanel';

function renderPanel(onClose = vi.fn<ComponentProps<typeof FloatingMenuPanel>['onClose']>()) {
  const menuRef = createRef<HTMLDivElement>();
  const onPointerDown = vi.fn<NonNullable<ComponentProps<'div'>['onPointerDown']>>();
  render(
    <div onPointerDown={onPointerDown}>
      <FloatingMenuPanel
        menuRef={menuRef}
        position={{ top: 24, left: 48 }}
        onClose={onClose}
        className="actions-menu"
        width={220}
      >
        <button type="button" role="menuitem" disabled>Unavailable first action</button>
        <button type="button" role="menuitem">First</button>
        <button type="button" role="menuitem" disabled>Unavailable middle action</button>
        <button type="button" role="menuitem">Second</button>
        <button type="button" role="menuitem">Third</button>
        <button type="button" role="menuitem" disabled>Unavailable last action</button>
      </FloatingMenuPanel>
    </div>,
  );
  return { menuRef, onClose, onPointerDown };
}

describe('FloatingMenuPanel', () => {
  it('portals the positioned menu to the document body and contains pointer events', () => {
    const { menuRef, onPointerDown } = renderPanel();

    const menu = screen.getByRole('menu');
    expect(menu.parentElement).toBe(document.body);
    expect(menuRef.current).toBe(menu);

    fireEvent.pointerDown(menu);
    expect(onPointerDown).not.toHaveBeenCalled();
  });

  it('cycles enabled menu-item focus with arrow, Home, and End keys', () => {
    renderPanel();
    const items = ['First', 'Second', 'Third'].map(name => screen.getByRole('menuitem', { name }));

    items[0].focus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(items[2]).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(items[2]).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(items[0]).toHaveFocus();
  });

  it.each(['Escape', 'Tab'])('requests dismissal when %s is pressed', (key) => {
    const onClose = vi.fn<ComponentProps<typeof FloatingMenuPanel>['onClose']>();
    renderPanel(onClose);

    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'First' }), { key });

    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('floating form keyboard interaction', () => {
  it('leaves form keys and Tab between fields to the controls', () => {
    const onClose = vi.fn<ComponentProps<typeof FloatingMenuPanel>['onClose']>();
    render(<FloatingMenuPanel menuRef={createRef<HTMLDivElement>()} position={{ top: 0, left: 0 }}
      onClose={onClose} keyboardMode="form" ariaLabel="Dates">
      <input aria-label="From" type="date" /><input aria-label="To" type="date" />
      <button type="button">Apply</button>
    </FloatingMenuPanel>);
    const input = screen.getByLabelText('From');
    input.focus();
    expect(fireEvent.keyDown(input, { key: 'ArrowDown' })).toBe(true);
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(onClose).not.toHaveBeenCalled();
  });
});
