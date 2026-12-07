import { StrictMode, useState, type ComponentProps } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TableColumnDef } from '../Table/Table.types';
import PageContainer from './PageContainer';
import usePageMessageReporter from '../PageMessageOverlay/usePageMessageReporter';

const columns: TableColumnDef<{ name: string; status: string }>[] = [
  { id: 'name', header: 'Name', accessorKey: 'name' },
  { id: 'status', header: 'Status', accessorKey: 'status' },
];

describe('PageContainer', () => {
  it('keeps actions and messages available while preventing toolbar inputs and content from mounting until ready', () => {
    const preferences = makePreferences();
    const onAdd = vi.fn<NonNullable<ComponentProps<'button'>['onClick']>>();
    const contentMounted = vi.fn<() => void>();
    function Content() {
      contentMounted();
      return <p>Records</p>;
    }
    const props = {
      preferences,
      tablePreferences: { hiddenColumns: [], setHiddenColumns: vi.fn() },
      columns,
      search: { label: 'Search records', placeholder: 'Find records' },
      title: 'Records',
      ariaLabel: 'Record overview',
      actions: <button onClick={onAdd}>Add record</button>,
      messages: ['Reference options unavailable'],
      dashboardContainer: <Content />,
      table: <Content />,
      calendar: <Content />,
      loadingLabel: 'Restoring records…',
    };
    const { rerender } = render(<PageContainer {...props} preferences={{ ...preferences, ready: false }} />);

    expect(screen.getByRole('status')).toHaveTextContent('Restoring records…');
    expect(screen.getByRole('alert')).toHaveTextContent('Reference options unavailable');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Filters' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /View:/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Columns' })).not.toBeInTheDocument();
    expect(contentMounted).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Add record' }));
    expect(onAdd).toHaveBeenCalledOnce();

    rerender(<PageContainer {...props} preferences={preferences} />);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Search records' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View: Table' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Columns' })).toBeInTheDocument();
    expect(contentMounted).toHaveBeenCalledTimes(2);
  });

  it('selects the active view and exposes columns only for the table', () => {
    const preferences = makePreferences();
    const tablePreferences = { hiddenColumns: [], setHiddenColumns: vi.fn() };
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
    expect(tablePreferences.setHiddenColumns).toHaveBeenCalledWith(['status']);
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

describe('PageContainer child messages', () => {
  it('combines nested dashboard and body messages with page messages and clears only the departing source', () => {
    function Page({ first, showSecond }: { first: string | null; showSecond: boolean }) {
      return <PageContainer
        title="Records"
        ariaLabel="Records"
        messages={['Reference options unavailable']}
        dashboardContainer={<section><MessageReporter message={first} /></section>}
        table={showSecond ? <MessageReporter message="Records unavailable" /> : null}
      />;
    }
    const view = render(<StrictMode><Page first="Notes unavailable" showSecond /></StrictMode>);

    expect(screen.getByRole('alert')).toHaveTextContent('Reference options unavailable');
    expect(screen.getByRole('alert')).toHaveTextContent('Notes unavailable');
    expect(screen.getByRole('alert')).toHaveTextContent('Records unavailable');

    view.rerender(<StrictMode><Page first="Attendance unavailable" showSecond /></StrictMode>);
    expect(screen.getByRole('alert')).not.toHaveTextContent('Notes unavailable');
    expect(screen.getByRole('alert')).toHaveTextContent('Attendance unavailable');
    expect(screen.getByRole('alert')).toHaveTextContent('Records unavailable');

    view.rerender(<StrictMode><Page first={null} showSecond /></StrictMode>);
    expect(screen.getByRole('alert')).not.toHaveTextContent('Attendance unavailable');
    expect(screen.getByRole('alert')).toHaveTextContent('Records unavailable');

    view.rerender(<StrictMode><Page first={null} showSecond={false} /></StrictMode>);
    expect(screen.getByRole('alert')).toHaveTextContent('Reference options unavailable');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Records unavailable');
  });

  it('clears dashboard and active-view reports when saved preferences become unready', () => {
    function Page({ ready, view }: { ready: boolean; view: 'table' | 'calendar' }) {
      return <PageContainer
        title="Records"
        ariaLabel="Records"
        preferences={{ ready, view, setView: vi.fn() }}
        messages={['Page error']}
        dashboardContainer={<MessageReporter message="Dashboard error" />}
        table={<MessageReporter message="Table error" />}
        calendar={<MessageReporter message="Calendar error" />}
      />;
    }
    const view = render(<Page ready view="table" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Table error');

    view.rerender(<Page ready view="calendar" />);
    expect(screen.getByRole('alert')).not.toHaveTextContent('Table error');
    expect(screen.getByRole('alert')).toHaveTextContent('Calendar error');
    expect(screen.getByRole('alert')).toHaveTextContent('Dashboard error');

    view.rerender(<Page ready={false} view="calendar" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Page error');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Calendar error');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Dashboard error');
  });

  it('isolates nested pages and gives explicit callbacks sole ownership of their reports', () => {
    const onMessageChange = vi.fn<NonNullable<Parameters<typeof usePageMessageReporter>[0]>>();
    function CallbackReporter() {
      usePageMessageReporter(onMessageChange, 'Callback-owned error');
      return null;
    }
    render(<PageContainer
      title="Outer"
      ariaLabel="Outer"
      dashboardContainer={<><MessageReporter message="Outer error" /><CallbackReporter /></>}
      table={<PageContainer title="Inner" ariaLabel="Inner" table={<MessageReporter message="Inner error" />} />}
    />);

    const outer = screen.getByRole('main', { name: 'Outer' });
    const inner = screen.getByRole('main', { name: 'Inner' });
    expect(within(inner).getByRole('alert')).toHaveTextContent('Inner error');
    expect(within(inner).getByRole('alert')).not.toHaveTextContent('Outer error');
    const outerAlert = within(outer).getAllByRole('alert').find(alert => !inner.contains(alert));
    expect(outerAlert).toHaveTextContent('Outer error');
    expect(outerAlert).not.toHaveTextContent('Inner error');
    expect(screen.queryByText('Callback-owned error')).not.toBeInTheDocument();
    expect(onMessageChange).toHaveBeenLastCalledWith(expect.objectContaining({ message: 'Callback-owned error' }));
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

/**
 * Reports nested child feedback without route-owned callback wiring.
 * @param props.message - Current child error.
 * @example <MessageReporter message="Notes unavailable" />
 */
function MessageReporter({ message }: { message: string | null }) {
  usePageMessageReporter(undefined, message);
  return null;
}
