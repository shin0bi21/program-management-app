import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AttendanceStatusSelect from './AttendanceStatusSelect';

describe('AttendanceStatusSelect', () => {
  it('prevents enrollment-only statuses for open attendance', () => {
    const onChange = vi.fn<ComponentProps<typeof AttendanceStatusSelect>['onChange']>();
    render(
      <AttendanceStatusSelect
        id="open-attendance-status"
        ariaLabel="Open attendance status"
        enrollmentRequired={false}
        value="present"
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole('combobox', { name: 'Open attendance status' }));
    expect(screen.queryByRole('option', { name: 'Late' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Absent' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Excused' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('option', { name: 'Not attended' }));
    expect(onChange).toHaveBeenCalledWith('');
  });
});
