import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';

describe('Dashboard', () => {
  it('keeps the dashboard and header mounted while only its data region loads', () => {
    const view = render(<Dashboard title="Notes" action={<button disabled>+ Add</button>} loading loadingLabel="Loading notes…">Old record notes</Dashboard>);
    const heading = screen.getByRole('heading', { name: 'Notes' });
    const dashboard = heading.closest('article');

    expect(screen.getByRole('status', { name: 'Loading notes…' })).toBeInTheDocument();
    expect(dashboard).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Old record notes')).not.toBeInTheDocument();

    view.rerender(<Dashboard title="Notes" action={<button>+ Add</button>}>New record notes</Dashboard>);

    expect(screen.getByRole('heading', { name: 'Notes' })).toBe(heading);
    expect(heading.closest('article')).toBe(dashboard);
    expect(dashboard).toHaveAttribute('aria-busy', 'false');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('New record notes')).toBeInTheDocument();
  });

  it('replaces detail metrics with one loading status while loading and preserves zero and unavailable values', () => {
    const view = render(<Dashboard
      title="Hours summary"
      details={[{ label: 'Cycle', value: 'Summer' }, { label: 'Hours', value: null }]}
    >Hours unavailable</Dashboard>);
    expect(screen.getByRole('article', { name: 'Hours summary' })).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('Hours unavailable')).toBeInTheDocument();

    view.rerender(<Dashboard
      title="Hours summary"
      loading
      loadingLabel="Loading hours summary…"
      details={[{ label: 'Cycle', value: 'Summer' }, { label: 'Hours', value: 12 }]}
    >Hours unavailable</Dashboard>);

    expect(screen.getByRole('article', { name: 'Hours summary' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status', { name: 'Loading hours summary…' })).toBeInTheDocument();
    expect(screen.queryByText('Cycle')).not.toBeInTheDocument();
    expect(screen.queryByText('Hours')).not.toBeInTheDocument();
    expect(screen.queryByText('Summer')).not.toBeInTheDocument();
    expect(screen.queryByText('12')).not.toBeInTheDocument();
    expect(screen.queryByText('Hours unavailable')).not.toBeInTheDocument();

    view.rerender(<Dashboard title="Hours summary" details={[{ label: 'Hours', value: 0 }]} />);

    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows a failed load with its reason and Retry instead of the empty message', () => {
    const retry = vi.fn();
    render(<Dashboard title="Notes" error={{ message: 'Notes unavailable', cause: new Error('Offline'), retry }} emptyMessage="No notes." />);

    expect(screen.getByRole('alert')).toHaveTextContent('Notes unavailable');
    expect(screen.getByText('Offline')).toBeInTheDocument();
    expect(screen.queryByText('No notes.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('keeps loaded content visible when a refresh fails', () => {
    render(<Dashboard title="Notes" error={{ message: 'Notes unavailable', cause: new Error('Offline'), retry: vi.fn() }}>Saved notes</Dashboard>);

    expect(screen.getByText('Saved notes')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Notes unavailable');
  });

  it('shows the empty message only without content, with or without details', () => {
    const { rerender } = render(<Dashboard title="Notes" emptyMessage="No notes." />);
    expect(screen.getByText('No notes.')).toBeInTheDocument();

    rerender(<Dashboard title="Hours" details={[{ label: 'Hours', value: null }]} emptyMessage="Select a staff member." />);
    expect(screen.getByText('Select a staff member.')).toBeInTheDocument();

    rerender(<Dashboard title="Notes" emptyMessage="No notes.">Saved notes</Dashboard>);
    expect(screen.queryByText('No notes.')).not.toBeInTheDocument();
  });
});
