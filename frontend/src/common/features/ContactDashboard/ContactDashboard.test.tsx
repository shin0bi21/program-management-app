import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ContactDashboard from './ContactDashboard';

describe('ContactDashboard', () => {
  it('distinguishes no selection from a selected record with no contact', () => {
    const { rerender } = render(<ContactDashboard contact={null} recordName="youth" selected={false} />);
    expect(screen.getByText('Select a youth to view the primary contact.')).toBeInTheDocument();

    rerender(<ContactDashboard contact={null} recordName="youth" selected />);
    expect(screen.getByText('No primary contact recorded.')).toBeInTheDocument();
  });

  it('shows the contact phone number and relationship', () => {
    render(<ContactDashboard contact={{ phoneNumber: '416-555-0101', relationship: 'parent' }} recordName="lead" selected />);

    expect(screen.getByText('416-555-0101')).toBeInTheDocument();
    expect(screen.getByText('Parent')).toBeInTheDocument();
  });
});
