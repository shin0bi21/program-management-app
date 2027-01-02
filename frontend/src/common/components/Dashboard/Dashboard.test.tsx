import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Dashboard from './Dashboard';

describe('Dashboard', () => {
  it('keeps the dashboard and its actions mounted while only its values load', () => {
    const view = render(<Dashboard title="Notes" details={[{ label: 'Notes', value: 12 }]} actions={[{ label: '+ Add', disabled: true, onClick: vi.fn() }]} loading loadingLabel="Loading notes…" />);
    const dashboard = screen.getByRole('article', { name: 'Notes' });
    const add = screen.getByRole('button', { name: '+ Add' });

    expect(screen.getByRole('status')).toHaveTextContent('Loading notes…');
    expect(dashboard).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('12')).not.toBeInTheDocument();

    view.rerender(<Dashboard title="Notes" details={[{ label: 'Notes', value: 3 }]} actions={[{ label: '+ Add', onClick: vi.fn() }]} />);

    expect(screen.getByRole('article', { name: 'Notes' })).toBe(dashboard);
    expect(screen.getByRole('button', { name: '+ Add' })).toBe(add);
    expect(dashboard).toHaveAttribute('aria-busy', 'false');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('shows zero as a value and a missing value as an em dash', () => {
    render(<Dashboard title="Hours summary" details={[{ label: 'Cycle', value: null }, { label: 'Hours', value: 0 }]} />);

    expect(screen.getByText('Cycle').nextSibling).toHaveTextContent('—');
    expect(screen.getByText('Hours').nextSibling).toHaveTextContent('0');
  });

  it('opens a value from its label only when it has something to open', () => {
    const onClick = vi.fn();
    render(<Dashboard title="Notes" details={[{ label: 'Health', value: 2, onClick }, { label: 'General', value: 0 }]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Health' }));

    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'General' })).not.toBeInTheDocument();
  });

  it('shows only the allowed actions and runs the chosen one', () => {
    const onClick = vi.fn();
    render(<Dashboard title="Notes" actions={[{ label: 'View', ariaLabel: 'View notes', onClick }, false]} />);

    fireEvent.click(screen.getByRole('button', { name: 'View notes' }));

    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('browses with the arrows and turns off the one with nowhere to go', () => {
    const onPrevious = vi.fn();
    render(<Dashboard title="Hours" navigation={{ label: 'cycle', onPrevious }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Previous cycle' }));

    expect(onPrevious).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Next cycle' })).toBeDisabled();
  });

  it('shows a failed load with its reason and Retry', () => {
    const retry = vi.fn();
    render(<Dashboard title="Notes" error={{ message: 'Notes unavailable', cause: new Error('Offline'), retry }} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Notes unavailable');
    expect(screen.getByText('Offline')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('keeps loaded values visible when a refresh fails', () => {
    render(<Dashboard title="Notes" details={[{ label: 'Notes', value: 3 }]} error={{ message: 'Notes unavailable', cause: new Error('Offline'), retry: vi.fn() }} />);

    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Notes unavailable');
  });

  it('replaces the values with the empty message', () => {
    const details = [{ label: 'Hours', value: null }];
    const { rerender } = render(<Dashboard title="Hours" details={details} emptyMessage="Select a staff member." />);
    expect(screen.getByText('Select a staff member.')).toBeInTheDocument();
    expect(screen.queryByText('Hours')).not.toBeInTheDocument();

    rerender(<Dashboard title="Hours" details={details} />);
    expect(screen.queryByText('Select a staff member.')).not.toBeInTheDocument();
    expect(screen.getByText('Hours')).toBeInTheDocument();
  });
});
