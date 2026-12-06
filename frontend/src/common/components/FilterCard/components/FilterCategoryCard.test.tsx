import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import FilterCategoryCard from './FilterCategoryCard';

const category = {
  id: 'status',
  label: 'Status',
  options: [{ id: 'active', label: 'Active' }, { id: 'inactive', label: 'Inactive' }],
};

describe('FilterCategoryCard', () => {
  it('replaces a single selection and submits it only on Apply', () => {
    const onApply = vi.fn<ComponentProps<typeof FilterCategoryCard>['onApply']>();
    render(<FilterCategoryCard
      category={{ ...category, selectionMode: 'single' }}
      value={['active']}
      onBack={vi.fn()}
      onApply={onApply}
    />);

    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Active' }));
    expect(screen.getByRole('menuitem', { name: 'Apply' })).toBeDisabled();

    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Inactive' }));
    expect(onApply).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Apply' }));
    expect(onApply).toHaveBeenCalledExactlyOnceWith(['inactive']);
  });

  it('supports multiple choices and toggles a selected draft off', () => {
    const onApply = vi.fn<ComponentProps<typeof FilterCategoryCard>['onApply']>();
    render(<FilterCategoryCard category={category} value={[]} onBack={vi.fn()} onApply={onApply} />);

    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Active' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Inactive' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Apply' }));
    expect(onApply).toHaveBeenLastCalledWith(['active', 'inactive']);

    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Active' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Apply' }));
    expect(onApply).toHaveBeenLastCalledWith(['inactive']);
  });

  it('keeps drafts through equivalent applied inputs and replaces them when the applied IDs change', () => {
    const props = { category, onBack: vi.fn(), onApply: vi.fn() };
    const { rerender } = render(<FilterCategoryCard {...props} value={[]} />);
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Active' }));

    rerender(<FilterCategoryCard {...props} value={[]} />);
    expect(screen.getByRole('menuitemcheckbox', { name: 'Active' })).toHaveAttribute('aria-checked', 'true');

    rerender(<FilterCategoryCard {...props} value={['inactive']} />);
    expect(screen.getByRole('menuitemcheckbox', { name: 'Active' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('menuitemcheckbox', { name: 'Inactive' })).toHaveAttribute('aria-checked', 'true');
  });

  it('clears an applied selection and its draft immediately', () => {
    const onApply = vi.fn<ComponentProps<typeof FilterCategoryCard>['onApply']>();
    const props = { category, onBack: vi.fn(), onApply };
    const { rerender } = render(<FilterCategoryCard {...props} value={[]} />);
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Active' }));
    expect(screen.getByRole('menuitem', { name: 'Clear' })).toBeDisabled();

    rerender(<FilterCategoryCard {...props} value={['active']} />);
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Inactive' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Clear' }));

    expect(screen.getByRole('menuitemcheckbox', { name: 'Active' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('menuitemcheckbox', { name: 'Inactive' })).toHaveAttribute('aria-checked', 'false');
    expect(onApply).toHaveBeenCalledExactlyOnceWith([]);
  });
});
