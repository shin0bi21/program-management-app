import type { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import Checklist from './Checklist';

const options = [{ id: 'fall', label: 'Fall 2026' }, { id: 'spring', label: 'Spring 2026' }];

it.each(['compact', 'form'] as const)('renders controlled native checkboxes with keyboard access (%s)', async variant => {
  const user = userEvent.setup();
  const onChange = vi.fn<ComponentProps<typeof Checklist>['onChange']>();
  const { rerender } = render(<Checklist variant={variant} options={options} value={['fall']} onChange={onChange} ariaLabel="Cycles" />);

  expect(screen.getByRole('group', { name: 'Cycles' })).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: 'Fall 2026' })).toBeChecked();
  await user.tab();
  await user.keyboard(' ');
  expect(onChange).toHaveBeenCalledWith([]);

  rerender(<Checklist variant={variant} options={options} value={[]} onChange={onChange} ariaLabel="Cycles" />);
  expect(screen.getByRole('checkbox', { name: 'Fall 2026' })).not.toBeChecked();
});

it.each([
  { variant: 'compact', inMenu: false },
  { variant: 'compact', inMenu: true },
  { variant: 'form', inMenu: false },
] as const)('disables every choice when locked ($variant, menu: $inMenu)', async ({ variant, inMenu }) => {
  const onChange = vi.fn<ComponentProps<typeof Checklist>['onChange']>();
  render(<Checklist variant={variant} options={options} value={['fall']} onChange={onChange} ariaLabel="Cycles" disabled inMenu={inMenu} />);

  for (const option of screen.getAllByRole(inMenu ? 'menuitemcheckbox' : 'checkbox')) {
    expect(option).toBeDisabled();
    await userEvent.click(option);
  }
  expect(onChange).not.toHaveBeenCalled();
});

it('preserves checkbox menu semantics without submitting a surrounding form', async () => {
  const onChange = vi.fn<ComponentProps<typeof Checklist>['onChange']>();
  const onSubmit = vi.fn<NonNullable<ComponentProps<'form'>['onSubmit']>>(event => event.preventDefault());
  render(<form onSubmit={onSubmit}><div role="menu">
    <Checklist options={options} value={['fall']} onChange={onChange} ariaLabel="Cycles" inMenu />
  </div></form>);

  expect(screen.getByRole('menuitemcheckbox', { name: 'Fall 2026' })).toHaveAttribute('aria-checked', 'true');
  await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Spring 2026' }));
  expect(onChange).toHaveBeenCalledWith(['fall', 'spring']);
  expect(onSubmit).not.toHaveBeenCalled();
});

it('replaces the selection when a single choice is activated', async () => {
  const onChange = vi.fn<ComponentProps<typeof Checklist>['onChange']>();
  render(<Checklist options={options} value={['fall']} onChange={onChange} ariaLabel="Cycles" selectionMode="single" />);

  await userEvent.click(screen.getByRole('checkbox', { name: 'Fall 2026' }));
  expect(onChange).toHaveBeenLastCalledWith(['fall']);

  await userEvent.click(screen.getByRole('checkbox', { name: 'Spring 2026' }));
  expect(onChange).toHaveBeenLastCalledWith(['spring']);
});

it('filters labels without changing selected values', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<ComponentProps<typeof Checklist>['onChange']>();
  render(<Checklist options={options} value={['fall']} onChange={onChange} ariaLabel="Cycles" search />);
  const search = screen.getByRole('textbox', { name: 'Search Cycles' });

  await user.type(search, 'SPRING');
  expect(screen.queryByRole('checkbox', { name: 'Fall 2026' })).not.toBeInTheDocument();
  expect(onChange).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: 'Clear search' }));
  expect(screen.getByRole('checkbox', { name: 'Fall 2026' })).toBeChecked();
  await user.type(search, 'absent');
  expect(screen.getByRole('status')).toHaveTextContent('No matching items.');
});

it('adds a search result beyond the initial batch and keeps choices hidden by search', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<ComponentProps<typeof Checklist>['onChange']>();
  const rows = Array.from({ length: 60 }, (_, index) => ({ id: String(index), label: `Person ${index + 1}` }));
  render(<Checklist options={rows} value={['0']} onChange={onChange} ariaLabel="People" dynamicItems search />);
  expect(screen.getAllByRole('checkbox')).toHaveLength(25);

  await user.type(screen.getByRole('textbox', { name: 'Search People' }), 'Person 60');
  await user.click(screen.getByRole('checkbox', { name: 'Person 60' }));
  expect(onChange).toHaveBeenCalledWith(['0', '59']);
});

it('shows loading, error, and empty states in place of the choices', () => {
  const props = { value: [], onChange: vi.fn(), ariaLabel: 'Cycles', emptyMessage: 'No cycles yet.' };
  const { rerender } = render(<Checklist {...props} options={options} loading error="Ignored while loading" />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading…');

  rerender(<Checklist {...props} options={options} error="Cycles failed" />);
  expect(screen.getByRole('alert')).toHaveTextContent('Cycles failed');
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();

  rerender(<Checklist {...props} options={[]} />);
  expect(screen.getByText('No cycles yet.')).toBeInTheDocument();
});
