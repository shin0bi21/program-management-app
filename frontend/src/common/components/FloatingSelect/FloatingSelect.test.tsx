import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FloatingSelect from './FloatingSelect';

const options = [
  { id: 'one', label: 'School One' },
  { id: 'two', label: 'School Two' },
];

describe('FloatingSelect', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows Loading… over any selection and disables the field while choices load', () => {
    render(<FloatingSelect id="school" value="one" options={options} savedOption={undefined} onChange={vi.fn()} loading />);

    const input = screen.getByRole('combobox');
    expect(input).toBeDisabled();
    expect(input).toHaveAttribute('placeholder', 'Loading…');
    expect(input).toHaveValue('');
  });

  it('preserves field labels, errors, disabled state, and option actions', () => {
    const onEdit = vi.fn<(optionId: string) => void>();
    const onAdd = vi.fn<NonNullable<ComponentProps<typeof FloatingSelect>['action']>['onSelect']>();
    const onChange = vi.fn<NonNullable<ComponentProps<typeof FloatingSelect>['onChange']>>();
    const props = {
      id: 'school',
      value: 'one',
      options,
      savedOption: undefined,
      onChange,
      action: { label: 'Add school', onSelect: onAdd },
      optionActions: (option: typeof options[number]) => [{ label: 'Edit', onSelect: () => onEdit(option.id) }],
    };
    const { rerender } = render(<><label htmlFor="school">School</label><FloatingSelect {...props} disabled /></>);
    expect(screen.getByLabelText('School')).toBeDisabled();

    rerender(<><label htmlFor="school">School</label><FloatingSelect {...props} aria-invalid aria-describedby="error" />
      <span id="error">Choose a school</span></>);
    fireEvent.click(screen.getByLabelText('School'));
    expect(screen.getByRole('combobox', { name: 'School' })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('combobox')).toHaveAccessibleDescription('Choose a school');
    fireEvent.click(screen.getByRole('button', { name: 'Edit School One' }));
    expect(onEdit).toHaveBeenCalledWith('one');
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('School'));
    fireEvent.click(screen.getByRole('button', { name: 'Add school' }));
    expect(onAdd).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a fixed choice when no onChange is given', () => {
    render(<FloatingSelect id="school" value="one" options={options} savedOption={undefined} />);

    const input = screen.getByRole('combobox');
    expect(input).toBeDisabled();
    expect(input).toHaveValue('School One');
  });

  it('always offers the saved option, without repeating it when it is already in the list', () => {
    const savedOption = { id: 'old', label: 'Closed School' };
    const { rerender } = render(
      <FloatingSelect id="school" ariaLabel="School" value="old" options={options} savedOption={savedOption} onChange={vi.fn()} />,
    );
    const input = screen.getByRole('combobox', { name: 'School' });
    expect(input).toHaveValue('Closed School');
    fireEvent.click(input);
    expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['Closed School', 'School One', 'School Two']);

    rerender(
      <FloatingSelect id="school" ariaLabel="School" value="one" options={options} savedOption={options[0]} onChange={vi.fn()} />,
    );
    expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['School One', 'School Two']);
  });

  it('matches the menu width to the trigger width', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 360,
      height: 40,
      top: 20,
      right: 380,
      bottom: 60,
      left: 20,
      x: 20,
      y: 20,
      toJSON: () => ({}),
    } as DOMRect);
    render(<FloatingSelect id="school" value="" options={options} savedOption={undefined} onChange={vi.fn()} />);

    fireEvent.click(screen.getByRole('combobox'));
    expect(screen.getByRole('dialog')).toHaveStyle({ width: '360px' });
  });

  it('filters loaded choices without changing the controlled selection and resets each open session', () => {
    const onChange = vi.fn<NonNullable<ComponentProps<typeof FloatingSelect>['onChange']>>();
    const { rerender } = render(<FloatingSelect id="school" ariaLabel="School" value="one" options={options} savedOption={undefined} onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: 'School' });
    fireEvent.click(input);

    expect(input).toHaveAttribute('type', 'search');
    fireEvent.change(input, { target: { value: 'TWO' } });
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('option', { name: 'School Two' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('two');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'School' })).toHaveValue('School One');

    rerender(<FloatingSelect id="school" ariaLabel="School" value="two" options={options} savedOption={undefined} onChange={onChange} />);
    fireEvent.click(screen.getByRole('combobox', { name: 'School' }));
    expect(screen.getByRole('combobox', { name: 'School' })).toHaveValue('');
    expect(screen.getByRole('option', { name: 'School Two' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('option')).toHaveLength(2);
  });

  it('omits the Clear button inside FloatingSelect', () => {
    render(<FloatingSelect id="school" ariaLabel="School" value="one" options={options} savedOption={undefined} onChange={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
  });

  it('shows no results and never commits arbitrary text on Enter or Escape', () => {
    const onChange = vi.fn<NonNullable<ComponentProps<typeof FloatingSelect>['onChange']>>();
    render(<FloatingSelect id="school" value="one" options={options} savedOption={undefined} onChange={onChange} />);
    const input = screen.getByRole('combobox');
    fireEvent.click(input);

    fireEvent.change(input, { target: { value: 'New school' } });
    expect(screen.getByRole('status')).toHaveTextContent('No matching options.');
    expect(input).not.toHaveAttribute('aria-activedescendant');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('moves Tab focus from the field into a portalled action button', () => {
    render(<FloatingSelect
      id="school"
      ariaLabel="School"
      value=""
      options={options}
      savedOption={undefined}
      onChange={vi.fn()}
      action={{ label: 'Add school', onSelect: vi.fn() }}
    />);

    const input = screen.getByRole('combobox', { name: 'School' });
    fireEvent.click(input);
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Add school' })).toHaveFocus();
  });
});
