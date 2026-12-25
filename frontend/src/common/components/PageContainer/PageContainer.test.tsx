import { useState, type ComponentProps } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TableColumnDef } from '../Table/Table.types';
import PageContainer from './PageContainer';

const columns: TableColumnDef<{ name: string; status: string }>[] = [
  { id: 'name', header: 'Name', accessorKey: 'name' },
  { id: 'status', header: 'Status', accessorKey: 'status' },
];

describe('PageContainer', () => {
  it('mounts header controls and dashboards immediately and gates search, filters, and data views on ready', () => {
    const preferences = makePreferences();
    const onAdd = vi.fn<NonNullable<ComponentProps<'button'>['onClick']>>();
    const dashboardMounted = vi.fn<() => void>();
    const contentMounted = vi.fn<() => void>();
    function Dashboard() {
      dashboardMounted();
      return <p>Summary</p>;
    }
    function Content() {
      contentMounted();
      return <p>Records</p>;
    }
    const props = {
      preferences,
      tablePreferences: { columnVisibility: {}, setColumnVisibility: vi.fn() },
      columns,
      search: { label: 'Search records', placeholder: 'Find records' },
      title: 'Records',
      ariaLabel: 'Record overview',
      actions: <button onClick={onAdd}>Add record</button>,
      messages: ['Reference options unavailable'],
      dashboardContainer: <Dashboard />,
      table: <Content />,
      calendar: <Content />,
      loadingLabel: 'Restoring records…',
    };
    const { rerender } = render(<PageContainer {...props} preferences={{ ...preferences, ready: false }} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Reference options unavailable');
    expect(screen.getByRole('complementary')).toHaveTextContent('Summary');
    expect(dashboardMounted).toHaveBeenCalledOnce();
    expect(screen.getByRole('textbox', { name: 'Search records' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'View: Table' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Columns' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.queryByRole('menuitem', { name: 'Clear all' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('status').map(status => status.textContent)).toEqual(
      expect.arrayContaining(['Restoring records…', 'Loading…']),
    );
    expect(contentMounted).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Add record' }));
    expect(onAdd).toHaveBeenCalledOnce();

    rerender(<PageContainer {...props} preferences={preferences} />);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Search records' })).toBeEnabled();
    expect(screen.getByRole('menuitem', { name: 'Clear all' })).toBeEnabled();
    expect(contentMounted).toHaveBeenCalledOnce();
  });

  it('selects the active view and exposes columns only for the table', () => {
    const preferences = makePreferences();
    const tablePreferences = { columnVisibility: {}, setColumnVisibility: vi.fn() };
    function Harness() {
      const [view, setView] = useState<'table' | 'calendar'>('calendar');
      return (
        <PageContainer
          preferences={{ ...preferences, view, setView }}
          tablePreferences={tablePreferences}
          columns={columns}
          search={{ label: 'Search records' }}
          title="Records"
          ariaLabel="Record overview"
          dashboardContainer={<p>Summary</p>}
          table={<p>Table content</p>}
          calendar={<p>Calendar content</p>}
        />
      );
    }
    render(<Harness />);

    const dashboardContainer = screen.getByRole('complementary');
    const calendar = screen.getByText('Calendar content');
    expect(dashboardContainer).toHaveClass('dashboard-container');
    expect(within(dashboardContainer).getByText('Summary')).toBeInTheDocument();
    expect(dashboardContainer.nextElementSibling).toHaveClass('page-body');
    expect(dashboardContainer.nextElementSibling).toContainElement(calendar);
    expect(screen.queryByText('Table content')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Columns' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View: Calendar' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Table' }));

    expect(screen.getByText('Table content')).toBeInTheDocument();
    expect(screen.getByRole('complementary')).toBe(dashboardContainer);
    expect(screen.queryByText('Calendar content')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Status' }));
    expect(tablePreferences.setColumnVisibility).toHaveBeenCalledWith({ status: false });
  });

  it('applies one filter on Apply and clears every supplied filter in one patch', () => {
    const preferences = makePreferences();
    const { filters } = preferences;
    render(<PageContainer title="Records" ariaLabel="Records" preferences={{ ready: true, filters }} table={<p>Records</p>} />);

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Status/ }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Active' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Apply' }));
    expect(filters.apply).toHaveBeenCalledExactlyOnceWith({ statuses: [] });

    fireEvent.click(screen.getByRole('menuitem', { name: 'Back to filter categories' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Clear all' }));
    expect(filters.apply).toHaveBeenCalledTimes(2);
    expect(filters.apply).toHaveBeenLastCalledWith({ statuses: [], roles: [] });
  });
});

/**
 * Supplies ready collection preferences with observable action callbacks.
 * @returns Fresh preferences so each test owns its action history.
 * @example makePreferences().search.appliedValue // 'saved'
 */
function makePreferences() {
  return {
    search: {
      appliedValue: 'saved',
      apply: vi.fn(),
    },
    filters: {
      definitions: [{ id: 'statuses' as const, label: 'Status', options: [{ id: 'active', label: 'Active' }] }],
      values: { statuses: ['active'], roles: ['staff'] },
      apply: vi.fn(),
    },
    ready: true,
    view: 'table' as 'table' | 'calendar',
    setView: vi.fn(),
  };
}
