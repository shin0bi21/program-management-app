import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import IntakeInformationDashboard from './IntakeInformationDashboard';

describe('IntakeInformationDashboard', () => {
  it('distinguishes no selection from a selected lead without intake information', () => {
    const { rerender } = render(<IntakeInformationDashboard selected={false} />);
    expect(screen.getByText('Select a lead to view intake information.')).toBeInTheDocument();

    rerender(<IntakeInformationDashboard selected notes="   " />);
    expect(screen.getByText('No intake information recorded.')).toBeInTheDocument();
  });

  it('shows the submitted intake information', () => {
    render(<IntakeInformationDashboard selected notes="Needs evening contact." />);
    expect(screen.getByText('Needs evening contact.')).toBeInTheDocument();
  });
});
