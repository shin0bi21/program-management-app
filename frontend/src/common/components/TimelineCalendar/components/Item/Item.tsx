import { useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import FloatingMenuPanel from '../../../FloatingMenu/FloatingMenuPanel';
import type { ItemDensity } from '../Row/utils/itemPosition';
import type { CalendarItem } from '../../types';
import useItemDetails from './hooks/useItemDetails/useItemDetails';
import useItemMenu from './hooks/useItemMenu/useItemMenu';
import './Item.css';

interface ItemProps extends CalendarItem {
  /** Row-calculated placement; leave it out to show the item on its own, outside a calendar row. */
  layout?: {
    style: CSSProperties;
    density: ItemDensity;
    startsInWindow: boolean;
    endsInWindow: boolean;
    hideSummary: boolean;
  };
  onSelect?: () => void;
  onActivate?: () => void;
  selected?: boolean;
}

/**
 * Displays one calendar item with hover/focus details, optional actions, and resize handles.
 * GridBody runs moves and resizes; it finds the pressed item and handle by their data attributes.
 * @example A three-day task shows one title across its date columns and its full schedule on hover.
 */
export default function Item({
  id,
  start,
  end,
  layout,
  selected = false,
  onSelect,
  onActivate,
  draggable,
  resizable,
  ariaLabel,
  className = '',
  leading,
  summary,
  detailTitle,
  detailBadges,
  details,
  actions = [],
  onEdit,
  onDelete,
}: ItemProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const detailsId = `calendar-item-details-${id}`;
  const hasActions = actions.length > 0 || Boolean(onEdit || onDelete);
  const itemDetails = useItemDetails(triggerRef);
  const menu = useItemMenu({ triggerRef, hasActions, hideDetails: itemDetails.hideDetails, showDetails: itemDetails.showDetails });

  /**
   * Shows the handle for one edge; its click selects the row but stops before activating the item.
   * @example resizeHandle('end') // a button labelled "Resize end of task-1"
   */
  function resizeHandle(edge: 'start' | 'end') {
    return (
      <button
        type="button"
        className={`resize-handle ${edge}`}
        data-resize-edge={edge}
        aria-label={`Resize ${edge} of ${id}`}
        onClick={event => event.stopPropagation()}
      />
    );
  }

  const content = (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`calendar-item${selected ? ' selected' : ''}${menu.isOpen ? ' menu-open' : ''}${className ? ` ${className}` : ''}`}
        aria-label={`${ariaLabel}${hasActions ? '. Open actions' : ''}`}
        aria-haspopup={hasActions ? 'menu' : undefined}
        aria-expanded={hasActions ? menu.isOpen : undefined}
        aria-describedby={itemDetails.position ? detailsId : undefined}
        onMouseEnter={itemDetails.onMouseEnter}
        onMouseLeave={itemDetails.hideDetails}
        onFocus={itemDetails.onFocus}
        onBlur={itemDetails.hideDetails}
        onPointerDown={itemDetails.hideDetails}
        onClick={menu.onClick}
      >
        {leading !== undefined && leading !== null && <strong>{leading}</strong>}
        <span className="summary">{summary}</span>
      </button>
      {itemDetails.position && createPortal(
        <div
          ref={itemDetails.detailRef}
          id={detailsId}
          role="tooltip"
          className="calendar-item-details"
          style={{ top: itemDetails.position.top, left: itemDetails.position.left }}
        >
          {detailTitle != null && (
            <strong className={detailBadges ? 'title' : undefined}>
              {detailTitle}
              {detailBadges && <span className="badges">{detailBadges}</span>}
            </strong>
          )}
          <dl>
            {details.map(detail => (
              <div
                key={detail.label}
                className={[
                  detail.multiline ? 'multiline' : '',
                  detail.sectionStart ? 'section-start' : '',
                ].filter(Boolean).join(' ') || undefined}
              >
                <dt>{detail.label}</dt>
                <dd>{detail.value}</dd>
              </div>
            ))}
          </dl>
        </div>,
        document.body,
      )}
      {menu.position && hasActions && createPortal(
        <FloatingMenuPanel
          menuRef={menu.menuRef}
          position={menu.position}
          onClose={menu.close}
          className="calendar-item-menu"
          width={150}
        >
          {menu.showTouchDetails && (
            <button
              type="button"
              role="menuitem"
              onClick={menu.viewDetails}
            >
              View details
            </button>
          )}
          {actions.map(action => (
            <button
              key={action.id}
              type="button"
              role="menuitem"
              className={action.variant === 'danger' ? 'delete' : undefined}
              onClick={event => menu.runAction(event, action.onClick)}
            >
              {action.label}
            </button>
          ))}
          {onEdit && (
            <button
              type="button"
              role="menuitem"
              onClick={event => menu.runAction(event, onEdit)}
            >
              Edit
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              role="menuitem"
              className="delete"
              onClick={event => menu.runAction(event, onDelete)}
            >
              Delete
            </button>
          )}
        </FloatingMenuPanel>,
        document.body,
      )}
    </>
  );

  if (!layout) return content;

  return (
    <div
      className={getPositionedItemClassName(layout, draggable, resizable)}
      data-item-id={id}
      data-item-density={layout.density}
      data-item-start={start}
      data-item-end={end}
      style={layout.style}
      onPointerDownCapture={itemDetails.hideDetails}
      onClickCapture={onSelect}
      onClick={onActivate}
    >
      {resizable && layout.startsInWindow && resizeHandle('start')}
      {content}
      {resizable && layout.endsInWindow && resizeHandle('end')}
    </div>
  );
}

/**
 * Produces wrapper modifiers from row-calculated clipping, density, and capabilities.
 * @returns Space-separated CSS classes for placement, clipping, and enabled interactions.
 * @example A compact item clipped at its start includes "compact continues-before".
 */
function getPositionedItemClassName(layout: NonNullable<ItemProps['layout']>, draggable?: boolean, resizable?: boolean) {
  return [
    'item', 'positioned-item', layout.density,
    !layout.startsInWindow ? 'continues-before' : '',
    !layout.endsInWindow ? 'continues-after' : '',
    layout.hideSummary ? 'summaries-hidden' : '',
    draggable ? 'draggable' : '',
    resizable ? 'resizable' : '',
  ].filter(Boolean).join(' ');
}
