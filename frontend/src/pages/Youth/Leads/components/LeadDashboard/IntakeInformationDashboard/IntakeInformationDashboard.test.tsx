import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeLead } from '../../../../../../tests/factories/lead';
import { renderWithQueryClient as render } from '../../../../../../tests/queryClientTestUtils';
import IntakeInformationDashboard from './IntakeInformationDashboard';

describe('IntakeInformationDashboard', () => {
  it('distinguishes no selection from a selected lead without intake information', () => {
    const { rerender } = render(<IntakeInformationDashboard lead={null} />);
    expect(screen.getByText('Select a lead to view intake information.')).toBeInTheDocument();

    rerender(<IntakeInformationDashboard lead={makeLead({ notes: '   ' })} />);
    expect(screen.getByText('Not provided')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View intake information' })).toBeDisabled();
  });

  it('opens the submitted intake information', () => {
    render(<IntakeInformationDashboard lead={makeLead({ notes: 'Needs evening contact.' })} />);
    expect(screen.getByText('Provided')).toBeInTheDocument();
    expect(screen.queryByText('Needs evening contact.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'View intake information' }));

    expect(screen.getByRole('dialog', { name: 'Intake Information' })).toBeInTheDocument();
    expect(screen.getByText('Needs evening contact.')).toBeInTheDocument();
  });
});
