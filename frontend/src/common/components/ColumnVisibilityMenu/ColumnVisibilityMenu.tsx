import { useMemo, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faColumns } from '@fortawesome/free-solid-svg-icons';
import Button from '../Button/Button';
import FloatingMenuPanel from '../FloatingMenu/FloatingMenuPanel';
import { useFloatingMenu } from '../FloatingMenu/hooks/useFloatingMenu';
import type { ColumnVisibilityState, RowData } from '@tanstack/react-table';
import {
  getTableColumnCanHide,
  getTableColumnHeader,
  getTableColumnId,
  type TableColumnDef,
} from '../Table/Table.types';
import './ColumnVisibilityMenu.css';

interface ColumnVisibilityMenuProps<T extends RowData> {
  columns: TableColumnDef<T, unknown>[];
  columnVisibility: ColumnVisibilityState;
  onColumnVisibilityChange: (visibility: ColumnVisibilityState) => void;
}

/**
 * Displays controlled column visibility choices using TanStack ColumnVisibilityState and prevents hiding the final visible hideable column.
 * Changes leave the menu open; the caller supplies the updated visibility map.
 * @param props.columns - Flat columns with stable IDs and string titles; enableHiding=false excludes a column.
 * @param props.columnVisibility - Visibility map; omitted keys are visible and false hides a column.
 * @param props.onColumnVisibilityChange - Receives the updated visibility map.
 * @example Unchecking Notes sets columnVisibility.notes to false while leaving other columns visible.
 */
export default function ColumnVisibilityMenu<T extends RowData>({
  columns,
  columnVisibility,
  onColumnVisibilityChange,
}: ColumnVisibilityMenuProps<T>) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hideableColumns = useMemo(
    () => columns.filter(getTableColumnCanHide),
    [columns],
  );
  const { isOpen, toggle, close, position, menuRef } = useFloatingMenu(
    triggerRef,
    { side: 'bottom', align: 'end' },
    {
      widthEstimate: 220,
      heightEstimate: hideableColumns.length * 40 + 50,
      dismissOnViewportChange: false,
    },
  );
  const visibleCount = hideableColumns.filter(
    column => columnVisibility[getTableColumnId(column)] !== false,
  ).length;

  /**
   * Requests a visibility toggle unless it would hide the last hideable column.
   * @param key - ID of one of this menu's hideable columns.
   * @example Toggling a hidden 'notes' removes its false entry from columnVisibility.
   */
  const toggleColumn = (key: string) => {
    const hidden = columnVisibility[key] === false;
    if (!hidden && visibleCount === 1) return;

    const nextVisibility: ColumnVisibilityState = { ...columnVisibility };
    if (hidden) delete nextVisibility[key];
    else nextVisibility[key] = false;

    onColumnVisibilityChange(nextVisibility);
  };

  return (
    <>
      <Button ref={triggerRef} variant="secondary" className="column-visibility-menu-trigger" aria-label="Columns" aria-haspopup="menu" aria-expanded={isOpen} onClick={toggle}>
        <FontAwesomeIcon icon={faColumns} aria-hidden="true" />
        <span className="caption">Columns</span>
      </Button>
      {position && (
        <FloatingMenuPanel menuRef={menuRef} position={position} onClose={close} className="column-visibility-menu" width={220}>
          <div className="title">Columns</div>
          {hideableColumns.map(column => {
            const key = getTableColumnId(column);
            const visible = columnVisibility[key] !== false;
            const disableHide = visible && visibleCount === 1;

            return (
              <button key={key} type="button" role="menuitemcheckbox" aria-checked={visible} disabled={disableHide} className="option" onClick={() => toggleColumn(key)}>
                <span className={`checkbox${visible ? ' checked' : ''}`}>{visible && <FontAwesomeIcon icon={faCheck} />}</span>
                <span>{getTableColumnHeader(column)}</span>
              </button>
            );
          })}
        </FloatingMenuPanel>
      )}
    </>
  );
}
