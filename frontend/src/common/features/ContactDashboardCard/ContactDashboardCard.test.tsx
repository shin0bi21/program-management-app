import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ContactDashboardCard from './ContactDashboardCard';

describe('ContactDashboardCard', () => {
  it('distinguishes no row selection from a selected row with no contact', () => {
    const { rerender } = render(<ContactDashboardCard contact={null} selected={false} />);
    expect(screen.getByText('Select a row to view the primary contact.')).toBeInTheDocument();

    rerender(<ContactDashboardCard contact={null} selected />);
    expect(screen.getByText('No primary contact recorded.')).toBeInTheDocument();
  });
});
