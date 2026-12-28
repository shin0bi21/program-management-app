import { useRef, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import FloatingMenuPanel from '../../../FloatingMenu/FloatingMenuPanel';
import type { ItemPlacement } from '../../calendarContext';
import type { CalendarItem } from '../../types';
import useItemDetails from './hooks/useItemDetails/useItemDetails';
import useItemMenu from './hooks/useItemMenu/useItemMenu';
import useItemMove from './hooks/useItemMove/useItemMove';
import useItemResize from './hooks/useItemResize/useItemResize';
import './Item.css';

interface ItemProps extends CalendarItem {
  placement?: ItemPlacement;
  selected?: boolean;
}

/**
 * Displays one calendar item with hover/focus details and optional actions, moving, and resizing.
 * @example A three-day task shows one title across its date columns and its full schedule on hover.
 */
export default function Item({
  id,
  placement,
  ariaLabel,
  selected = false,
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

  const move = useItemMove(placement, itemDetails.hideDetails);
  const resize = useItemResize(id, placement, itemDetails.hideDetails);

  /**
   * Ignores the click left by a drag; ordinary clicks select the item's row before activation.
   * @example A completed drag cannot also select or open the underlying item.
   */
  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!placement) return;

    if (placement.environment.isClickSuppressed()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    placement.onSelect();
  };

  const handleActivate = () => placement?.onActivate();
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

  if (!placement) return content;

  const { layout, target } = placement;

  return (
    <div
      className={getPositionedItemClassName(placement)}
      data-item-density={layout.density}
      data-item-row-id={layout.rowId}
      data-item-start={target.item.start}
      data-item-end={target.item.end}
      style={layout.style}
      onPointerDown={move.onPointerDown}
      onClickCapture={handleClickCapture}
      onClick={handleActivate}
    >
      {resize.startHandle && <button {...resize.startHandle} />}
      {content}
      {resize.endHandle && <button {...resize.endHandle} />}
    </div>
  );
}

/**
 * Produces wrapper modifiers from row-calculated clipping, density, and capabilities.
 * @returns Space-separated CSS classes for placement, clipping, and enabled interactions.
 * @example A compact item clipped at its start includes "compact continues-before".
 */
function getPositionedItemClassName({ layout, target }: ItemPlacement) {
  return [
    'item', 'positioned-item', layout.density,
    !layout.startsInWindow ? 'continues-before' : '',
    !layout.endsInWindow ? 'continues-after' : '',
    layout.hideSummary ? 'summaries-hidden' : '',
    target.item.draggable ? 'draggable' : '',
    target.item.resizable ? 'resizable' : '',
  ].filter(Boolean).join(' ');
}
