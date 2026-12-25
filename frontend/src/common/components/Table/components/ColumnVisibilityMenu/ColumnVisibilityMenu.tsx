import { useMemo, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faColumns } from '@fortawesome/free-solid-svg-icons';
import type { RowData } from '@tanstack/react-table';
import Button from '../../../Button/Button';
import FloatingMenuPanel from '../../../FloatingMenu/FloatingMenuPanel';
import { useFloatingMenu } from '../../../FloatingMenu/hooks/useFloatingMenu';
import type { TableColumnInstance } from '../../Table.types';
import { getTableColumnHeader } from '../../table.utils';
import './ColumnVisibilityMenu.css';

interface ColumnVisibilityMenuProps<T extends RowData> {
  columns: TableColumnInstance<T>[];
}

/**
 * Displays column visibility choices backed directly by TanStack leaf columns and prevents hiding
 * the final visible hideable column. Changes leave the menu open.
 * @param props.columns - Leaf columns from the table instance; enableHiding=false excludes a column.
 * @example Unchecking Notes toggles that column off via TanStack's visibility handler.
 */
export default function ColumnVisibilityMenu<T extends RowData>({
  columns,
}: ColumnVisibilityMenuProps<T>) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hideableColumns = useMemo(
    () => columns.filter(column => column.getCanHide()),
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
  const visibleCount = hideableColumns.filter(column => column.getIsVisible()).length;

  return (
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

            return (
              <button
                key={column.id}
                type="button"
                role="menuitemcheckbox"
                aria-checked={visible}
                disabled={disableHide}
                className="option"
                onClick={() => {
                  if (!disableHide) column.toggleVisibility();
                }}
              >
                <span className={`checkbox${visible ? ' checked' : ''}`}>
                  {visible && <FontAwesomeIcon icon={faCheck} />}
                </span>
                <span>{getTableColumnHeader(column)}</span>
              </button>
            );
          })}
        </FloatingMenuPanel>
      )}
    </>
  );
}
