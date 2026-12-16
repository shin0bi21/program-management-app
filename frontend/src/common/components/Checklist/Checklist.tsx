import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { ReactNode } from 'react';

import SearchInput from '../SearchInput/SearchInput';
import { useChecklistItems } from './hooks/useChecklistItems';
import './Checklist.css';

interface ChecklistProps {
  options: readonly { id: string; label: string }[];
  value: readonly string[];
  onChange: (values: string[]) => void;
  ariaLabel: string;
  disabled?: boolean;
  inMenu?: boolean;
  selectionMode?: 'single' | 'multiple';
  variant?: 'compact' | 'form';
  dynamicItems?: boolean;
  search?: boolean;
  loading?: boolean;
  error?: ReactNode;
  emptyMessage?: string;
}

/**
 * Displays controlled checkbox choices, optionally filtered by a local search field.
 * In a floating panel, search requires keyboardMode="form" and the default inMenu=false.
 * @param props.options - Available choices with unique IDs and display labels.
 * @param props.value - IDs of the checked choices.
 * @param props.onChange - Receives the full updated selection, including checked choices outside the visible list.
 * @param props.inMenu - Uses checkbox menu items; the caller supplies the surrounding menu and its keyboard navigation.
 * @param props.selectionMode - Single-choice activation replaces the selection with that choice. Defaults to multiple.
 * @param props.search - Includes live filtering; choose once for the mounted checklist.
 * @param props.dynamicItems - Reveals 25 choices at a time as the user scrolls or tabs.
 * @param props.loading - Shows a loading status in place of the choices.
 * @param props.error - Shows an alert in place of the choices, such as a load failure with its retry action.
 * @param props.emptyMessage - Shown in place of the choices when there are none.
 * @example <Checklist options={cycles} value={['fall']} onChange={selectCycleIds} ariaLabel="Cycles" /> // checking Spring sends ['fall', 'spring']
 */
export default function Checklist({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  inMenu = false,
  selectionMode = 'multiple',
  variant = 'compact',
  dynamicItems = false,
  search: searchEnabled = false,
  loading = false,
  error,
  emptyMessage,
}: ChecklistProps) {
  const { itemsRef, setSearch, items, loadMoreItems, handleScroll } = useChecklistItems({
    options,
    dynamicItems,
    searchEnabled,
  });

  if (loading) return <p className="checklist-empty" role="status">Loading…</p>;
  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (options.length === 0 && emptyMessage) return <p className="checklist-empty">{emptyMessage}</p>;

  return (
    <div
      className={`checklist checklist--${variant}${dynamicItems ? ' checklist--dynamic' : ''}`}
      role="group"
      aria-label={ariaLabel}
    >
      {searchEnabled && (
        <SearchInput
          className="checklist-search"
          label={`Search ${ariaLabel}`}
          placeholder="Search…"
          disabled={disabled}
          onChange={setSearch}
        />
      )}
      <div className="checklist-items" ref={itemsRef} onScroll={handleScroll}>
        {items.map((option, index) => {
          const checked = value.includes(option.id);
          const isLastItem = index === items.length - 1;
          const toggledValue = checked ? value.filter(id => id !== option.id) : [...value, option.id];
          const nextValue = selectionMode === 'single' ? [option.id] : toggledValue;
          const content = (
            <>
              {(inMenu || variant === 'compact') && (
                <span aria-hidden="true" className={`checklist-indicator${checked ? ' checked' : ''}`}>
                  {checked && <FontAwesomeIcon icon={faCheck} />}
                </span>
              )}
              <span className="checklist-label">{option.label}</span>
            </>
          );

          return inMenu ? (
            <button
              key={option.id}
              type="button"
              role="menuitemcheckbox"
              aria-checked={checked}
              className="checklist-option"
              disabled={disabled}
              onClick={() => onChange(nextValue)}
              onFocus={isLastItem ? loadMoreItems : undefined}
            >
              {content}
            </button>
          ) : (
            <label key={option.id} className="checklist-option">
              <input
                type="checkbox"
                value={option.id}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(nextValue)}
                onFocus={isLastItem ? loadMoreItems : undefined}
              />
              {content}
            </label>
          );
        })}
        {searchEnabled && items.length === 0 && (
          <p className="checklist-empty" role="status">No matching items.</p>
        )}
      </div>
    </div>
  );
}
