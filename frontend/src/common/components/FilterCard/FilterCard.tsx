import { useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faFilter } from '@fortawesome/free-solid-svg-icons';
import { useFloatingMenu } from '../FloatingMenu/hooks/useFloatingMenu';
import { getMenuItems } from '../FloatingMenu/utils/floatingMenuUtils';
import Button from '../Button/Button';
import FloatingMenuPanel from '../FloatingMenu/FloatingMenuPanel';
import FilterCategoryCard from './components/FilterCategoryCard';
import type { FilterCardCategory, FilterCardValues } from './types';
import './FilterCard.css';

export type { FilterCardOption, FilterCardCategory, FilterCardValues } from './types';

interface FilterCardProps {
  categories: FilterCardCategory[];
  values: FilterCardValues;
  onApply: (categoryId: string, values: string[]) => void;
  onClearAll?: () => void;
  label?: string;
}

/**
 * Displays grouped filters and discards unapplied edits on Back or popup dismissal.
 * @param props.categories - Groups such as Status or Staff, with their available choices.
 * @param props.values - Applied choices in each group, e.g. { status: ['active'] }. Both the trigger and category list count these choices.
 * @param props.onApply - Receives the group ID and chosen values on Apply, or [] on group Clear; the caller updates values.
 * @param props.onClearAll - When provided, shows Clear all; the caller clears values for every group when invoked.
 * @example With values={{ status: ['active'] }}, uncheck Active and choose Apply to call onApply('status', []).
 */
export default function FilterCard({ categories, values, onApply, onClearAll, label = 'Filters' }: FilterCardProps): ReactElement {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { isOpen, open, close, position, menuRef } = useFloatingMenu(
    triggerRef,
    { side: 'bottom', align: 'end' },
    { widthEstimate: 264, heightEstimate: 320, dismissOnViewportChange: false },
  );
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const activeCategory = categories.find(category => category.id === activeCategoryId);

  /**
   * Closes the current session or opens at the category list.
   * @example Closing after an unapplied Active check and reopening with values={{ status: [] }} leaves Active unchecked.
   */
  const toggle = () => {
    if (isOpen) {
      close();
      return;
    }

    setActiveCategoryId(null);
    open();
  };

  useLayoutEffect(() => {
    if (!isOpen) return;

    getMenuItems(menuRef.current)[0]?.focus();
  }, [activeCategoryId, isOpen, menuRef]);

  const appliedCount = categories.reduce(
    (total, category) => total + (values[category.id]?.length ?? 0),
    0,
  );

  return <>
    <Button
      ref={triggerRef}
      variant="secondary"
      onClick={toggle}
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={isOpen}
      className="filter-card-trigger"
    >
      <FontAwesomeIcon icon={faFilter} />
      <span className="filter-card-trigger__label">{label}</span>
      {appliedCount > 0 && (
        <span className="filter-card-count" aria-label={`${appliedCount} active filters`}>
          {appliedCount}
        </span>
      )}
    </Button>

    {position && (
      <FloatingMenuPanel menuRef={menuRef} position={position} onClose={close} className="filter-card">
        {activeCategory ? (
          <FilterCategoryCard
            key={activeCategory.id}
            category={activeCategory}
            value={values[activeCategory.id] ?? []}
            onBack={() => setActiveCategoryId(null)}
            onApply={selected => onApply(activeCategory.id, selected)}
          />
        ) : <>
          <div className="filter-card-title">{label}</div>
          {categories.map(category => {
            const count = values[category.id]?.length ?? 0;

            return (
              <button
                key={category.id}
                type="button"
                role="menuitem"
                className="filter-card-category"
                onClick={() => setActiveCategoryId(category.id)}
              >
                <span>{category.label}</span>
                <span className="filter-card-category-meta">
                  {count > 0 && <span>{count}</span>}
                  <FontAwesomeIcon icon={faChevronRight} />
                </span>
              </button>
            );
          })}
          {onClearAll && (
            <div className="filter-card-root-footer">
              <Button
                role="menuitem"
                size="sm"
                onClick={onClearAll}
                disabled={appliedCount === 0}
              >
                Clear all
              </Button>
            </div>
          )}
        </>}
      </FloatingMenuPanel>
    )}
  </>;
}
