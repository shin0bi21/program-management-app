import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import FilterCard from './FilterCard';

const categories = [{
  id: 'status',
  label: 'Status',
  options: [{ id: 'active', label: 'Active' }, { id: 'inactive', label: 'Inactive' }],
}];

describe('FilterCard', () => {
  it('submits the category ID with the selected option IDs', () => {
    const onApply = vi.fn<ComponentProps<typeof FilterCard>['onApply']>();
    const cycle = { id: 'cycleIds', label: 'Cycle', options: [{ id: 'cycle-1', label: 'Fall' }] };
    render(<FilterCard categories={[cycle]} values={{}} onApply={onApply} />);

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cycle' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Fall' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Apply' }));

    expect(onApply).toHaveBeenCalledExactlyOnceWith('cycleIds', ['cycle-1']);
  });

  it('discards the draft on Back and keeps the applied count in the category list', () => {
    const onApply = vi.fn<ComponentProps<typeof FilterCard>['onApply']>();
    render(<FilterCard categories={categories} values={{ status: ['active'] }} onApply={onApply} />);

    openStatus();
    const back = screen.getByRole('menuitem', { name: 'Back to filter categories' });
    expect(back).toHaveFocus();
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Inactive' }));
    fireEvent.click(back);

    fireEvent.click(screen.getByRole('menuitem', { name: /^Status\s*1$/ }));
    expect(screen.getByRole('menuitemcheckbox', { name: 'Active' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('menuitemcheckbox', { name: 'Inactive' })).toHaveAttribute('aria-checked', 'false');
    expect(onApply).not.toHaveBeenCalled();
  });

  it('discards the draft when the whole popup is dismissed', () => {
    render(<FilterCard categories={categories} values={{ status: ['active'] }} onApply={vi.fn()} />);

    openStatus();
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Inactive' }));
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    openStatus();
    expect(screen.getByRole('menuitemcheckbox', { name: 'Inactive' })).toHaveAttribute('aria-checked', 'false');
  });

  it('keeps the category open when the results scroll', () => {
    render(<>
      <FilterCard categories={categories} values={{}} onApply={vi.fn()} />
      <section aria-label="Results" />
    </>);
    openStatus();

    fireEvent.scroll(screen.getByRole('region', { name: 'Results' }));

    expect(screen.getByRole('menuitem', { name: 'Back to filter categories' })).toBeVisible();
  });

  it('updates the trigger count and Clear all availability when applied values change', () => {
    const onApply = vi.fn<ComponentProps<typeof FilterCard>['onApply']>();
    const onClearAll = vi.fn<NonNullable<ComponentProps<typeof FilterCard>['onClearAll']>>();
    const { rerender } = render(
      <FilterCard categories={categories} values={{ status: ['active'] }} onApply={onApply} onClearAll={onClearAll} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.getByLabelText('1 active filters')).toBeVisible();
    expect(screen.getByRole('menuitem', { name: 'Clear all' })).toBeEnabled();

    rerender(<FilterCard categories={categories} values={{}} onApply={onApply} onClearAll={onClearAll} />);

    expect(screen.queryByLabelText('1 active filters')).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Clear all' })).toBeDisabled();
  });

  it('shows a loading spinner instead of categories while loading', () => {
    render(<FilterCard categories={categories} values={{ status: ['active'] }} loading onApply={vi.fn()} onClearAll={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));

    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    expect(screen.queryByRole('menuitem', { name: /Status/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Clear all' })).not.toBeInTheDocument();
  });
});

/**
 * Opens the Status group from a closed filter popup.
 * @example openStatus() // exposes the Active and Inactive choices
 */
function openStatus() {
  fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
  fireEvent.click(screen.getByRole('menuitem', { name: /Status/ }));
}
