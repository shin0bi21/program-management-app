import type { ReactNode } from 'react';
import type { TableColumnDef } from '../Table/Table.types';
import ColumnVisibilityMenu from '../ColumnVisibilityMenu/ColumnVisibilityMenu';
import FilterCard, { type FilterCardValues } from '../FilterCard/FilterCard';
import type { FilterCardCategory } from '../FilterCard/types';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import PageHeader from '../PageHeader/PageHeader';
import PageMessageOverlay, { type PageMessageValue } from '../PageMessageOverlay/PageMessageOverlay';
import { PageMessageContext, usePageMessages } from '../PageMessageOverlay/pageMessageContext';
import SearchInput from '../SearchInput/SearchInput';
import ViewMenu from '../ViewMenu/ViewMenu';
import './PageContainer.css';

export type PageView = 'table' | 'calendar';

interface PagePreferences<Values extends FilterCardValues = FilterCardValues> {
  /** Whether page preferences have restored. The toolbar inputs and data views mount when ready. */
  ready: boolean;
  search?: {
    appliedValue: string;
    apply: (search: string) => void;
  };
  filters?: {
    definitions: FilterCardCategory<Extract<keyof NoInfer<Values>, string>>[];
    values: Values;
    apply: (patch: Partial<NoInfer<Values>>) => void;
  };
  view?: PageView;
  setView?: (view: PageView) => void;
}

interface PageSearch {
  label: string;
  placeholder?: string;
}

type PageContent<Filters extends FilterCardValues> =
  | { table: ReactNode; calendar?: never; preferences?: PagePreferences<Filters> & { view?: never; setView?: never } }
  | { table: ReactNode; calendar: ReactNode; preferences: PagePreferences<Filters> & { view: PageView; setView: (view: PageView) => void } };

type PageContainerProps<T, Filters extends FilterCardValues> = PageContent<Filters> & {
  title: string;
  ariaLabel: string;
  className?: string;
  'data-view'?: string;
  actions?: ReactNode;
  messages?: readonly PageMessageValue[];
  loadingLabel?: string;
  loadingSpinner?: boolean;
  dashboardContainer?: ReactNode;
  search?: PageSearch;
  columns?: TableColumnDef<T>[];
  tablePreferences?: {
    hiddenColumns: string[];
    setHiddenColumns: (keys: string[]) => void;
  };
};

const VIEW_OPTIONS = [
  { id: 'calendar' as const, label: 'Calendar' },
  { id: 'table' as const, label: 'Table' },
];

/**
 * Displays a collection page with a toolbar, dashboard container, and table or calendar.
 * Actions and messages are available during preference restoration. The toolbar inputs,
 * dashboards, and data views mount when preferences are ready.
 * @param props.preferences - Readiness, applied search, filters, column visibility, and the current view. Defaults to ready when omitted.
 * @param props.ariaLabel - Name announced for the page's main content.
 * @param props.dashboardContainer - Dashboards displayed above the table or calendar. Pass dashboards directly so
 * usePageMessageReporter can report to this page.
 * @param props.columns - Table columns offered in the visibility menu.
 * @param props.search - Search label and placeholder; shown only when search preferences are also supplied.
 * @param props.table - The page's table.
 * @param props.calendar - The page's alternative calendar view, when available.
 * @example With preferences.view='calendar', the calendar mounts and the table stays unmounted.
 */
export default function PageContainer<T, Filters extends FilterCardValues = FilterCardValues>({
  title,
  ariaLabel,
  className,
  'data-view': dataView,
  actions,
  messages: pageMessages = [],
  preferences,
  loadingLabel = 'Loading page preferences…',
  loadingSpinner = false,
  dashboardContainer,
  search: searchConfig,
  columns,
  tablePreferences,
  table,
  calendar,
}: PageContainerProps<T, Filters>) {
  const { messages, reportMessage } = usePageMessages();
  const ready = preferences?.ready ?? true;
  const filters = preferences?.filters;
  const search = preferences?.search;

  const activeView = preferences?.view ?? 'table';
  const content = activeView === 'calendar' ? calendar : table;
  const contentClassName = activeView === 'calendar' ? 'page-calendar' : 'page-table';

  /**
   * Updates the category that FilterCard applied or cleared.
   * @example applyFilter('statuses', ['active'])
   */
  const applyFilter = (id: string, selected: string[]) => {
    filters?.apply({ [id]: selected } as Partial<Filters>);
  };

  /**
   * Clears all supplied filter fields, including categories hidden by the page.
   * @example clearFilters() // sends { statuses: [], roles: [] } for those two fields
   */
  const clearFilters = () => {
    if (!filters) return;

    const cleared: FilterCardValues = Object.fromEntries(
      Object.keys(filters.values).map(id => [id, []]),
    );
    filters.apply(cleared as Partial<Filters>);
  };

  return (
    <PageMessageContext.Provider value={reportMessage}>
      <main className={`page-container${className ? ` ${className}` : ''}`} aria-label={ariaLabel} data-view={dataView}>
        <PageHeader
          title={title}
          actions={actions}
          search={ready && searchConfig && search ? <SearchInput
            label={searchConfig.label}
            placeholder={searchConfig.placeholder}
            appliedValue={search.appliedValue}
            onApply={search.apply}
          /> : undefined}
          filters={ready && filters ? <FilterCard
            categories={filters.definitions}
            values={filters.values}
            onApply={applyFilter}
            onClearAll={clearFilters}
          /> : undefined}
          view={ready && preferences?.view ? <ViewMenu
            value={preferences.view}
            onChange={preferences.setView}
            options={VIEW_OPTIONS}
          /> : undefined}
          columns={ready && activeView === 'table' && columns && tablePreferences
            ? <ColumnVisibilityMenu
              columns={columns}
              hiddenColumnKeys={tablePreferences.hiddenColumns}
              onHiddenColumnKeysChange={tablePreferences.setHiddenColumns}
            />
            : undefined}
        />
        <PageMessageOverlay messages={[...pageMessages, ...messages]} />
        {/* Wait for saved preferences before mounting views that fetch data from those inputs. */}
        {ready ? (
          <>
            {dashboardContainer != null && <aside className="dashboard-container">{dashboardContainer}</aside>}
            <div className={contentClassName}>{content}</div>
          </>
        ) : (
          <p role="status" className={loadingSpinner ? 'page-loading-status' : undefined}>
            {loadingSpinner && <LoadingSpinner />}
            {loadingLabel}
          </p>
        )}
      </main>
    </PageMessageContext.Provider>
  );
}
