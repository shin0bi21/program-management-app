import { useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faChevronLeft, faChevronRight, faColumns } from '@fortawesome/free-solid-svg-icons';
import type { Column, RowData } from '@tanstack/react-table';
import Button from '../../../Button/Button';
import FloatingMenuPanel from '../../../FloatingMenu/FloatingMenuPanel';
import { useFloatingMenu } from '../../../FloatingMenu/hooks/useFloatingMenu';
import type { AppTableFeatures } from '../../table.utils';

interface TableToolbarProps<T extends RowData> {
  /** Leaf columns from TanStack Table; omit to hide the column visibility menu. */
  columns?: Column<AppTableFeatures, T, unknown>[];
  hasPreviousPage?: boolean;
  hasNextPage?: boolean;
  pagingDisabled?: boolean;
  onPreviousPage?: () => void;
  onNextPage?: () => void;
}

/**
 * Displays cursor pagination arrows and the column visibility menu above the table viewport.
 * Arrows mirror TimelineCalendar's Toolbar and disable when no page is available in that direction.
 * Column visibility uses TanStack directly, leaves the menu open on toggle, and prevents hiding the last column.
 * @param props.columns - Leaf columns from TanStack Table; enableHiding=false excludes a column, and omitting hides the menu.
 * @example Disabling Next when hasNextPage is false prevents navigating past the final cursor page.
 */
export default function TableToolbar<T extends RowData>({
  columns,
  hasPreviousPage = false,
  hasNextPage = false,
  pagingDisabled = false,
  onPreviousPage,
  onNextPage,
}: TableToolbarProps<T>) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hideableColumns = columns ? columns.filter(column => column.getCanHide()) : [];
  const { isOpen, toggle, close, position, menuRef } = useFloatingMenu(
    triggerRef,
    { side: 'bottom', align: 'end' },
    {
      widthEstimate: 220,
      heightEstimate: hideableColumns.length * 40 + 50,
      dismissOnViewportChange: false,
    },
  );

  const showArrows = Boolean(onPreviousPage && onNextPage);
  if (!showArrows && hideableColumns.length === 0) return null;

  const visibleCount = hideableColumns.filter(column => column.getIsVisible()).length;

  /**
   * Toggles a column's visibility unless it would hide the last visible hideable column.
   * @param column - Hideable TanStack leaf column.
   * @example Toggling a hidden Notes column restores its visibility.
   */
  const toggleColumn = (column: Column<AppTableFeatures, T, unknown>) => {
    if (column.getIsVisible() && visibleCount === 1) return;
    column.toggleVisibility();
  };

  return (
    <div className="header" aria-label="Table controls">
      {showArrows && (
        <div className="nav-arrows">
          <button
            type="button"
            className="nav-arrow"
            aria-label="Previous page"
            disabled={pagingDisabled || !hasPreviousPage}
            onClick={onPreviousPage}
          >
            <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="nav-arrow"
            aria-label="Next page"
            disabled={pagingDisabled || !hasNextPage}
            onClick={onNextPage}
          >
            <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
          </button>
        </div>
      )}
      {hideableColumns.length > 0 && (
        <>
          <Button
            ref={triggerRef}
            variant="secondary"
            className="column-visibility-menu-trigger"
            aria-label="Columns"
            aria-haspopup="menu"
            aria-expanded={isOpen}
            onClick={toggle}
          >
            <FontAwesomeIcon icon={faColumns} aria-hidden="true" />
            <span className="caption">Columns</span>
          </Button>
          {position && (
            <FloatingMenuPanel
              menuRef={menuRef}
              position={position}
              onClose={close}
              className="column-visibility-menu"
              width={220}
            >
              <div className="title">Columns</div>
              {hideableColumns.map(column => {
                const visible = column.getIsVisible();
                const disableHide = visible && visibleCount === 1;
                const label = typeof column.columnDef.header === 'string' ? column.columnDef.header : column.id;

                return (
                  <button
                    key={column.id}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={visible}
                    disabled={disableHide}
                    className="option"
                    onClick={() => toggleColumn(column)}
                  >
                    <span className={`checkbox${visible ? ' checked' : ''}`}>{visible && <FontAwesomeIcon icon={faCheck} />}</span>
                    <span>{label}</span>
                  </button>
                );
              })}
            </FloatingMenuPanel>
          )}
        </>
      )}
    </div>
  );
}
