import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeLead } from '../../../../../tests/factories/lead';
import IntakeInformationDashboard from './IntakeInformationDashboard';

describe('IntakeInformationDashboard', () => {
  it('distinguishes no selection from a selected lead without intake information', () => {
    const { rerender } = render(<IntakeInformationDashboard lead={null} />);
    expect(screen.getByText('Select a lead to view intake information.')).toBeInTheDocument();

    rerender(<IntakeInformationDashboard lead={makeLead({ notes: '   ' })} />);
    expect(screen.getByText('No intake information recorded.')).toBeInTheDocument();
  });

  it('shows the submitted intake information', () => {
    render(<IntakeInformationDashboard lead={makeLead({ notes: 'Needs evening contact.' })} />);
    expect(screen.getByText('Needs evening contact.')).toBeInTheDocument();
  });
});
