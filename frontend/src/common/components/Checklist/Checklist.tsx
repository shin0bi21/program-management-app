import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { ReactNode } from 'react';

import SearchInput from '../SearchInput/SearchInput';
import { useListItems } from '../../hooks/useListItems';
import { withSavedOptions } from '../../utils/savedOptions';
import './Checklist.css';

interface ChecklistOption {
  id: string;
  label: string;
}

/** A form checklist edits a record, so it must say which choices are saved; a filter has none. */
type ChecklistProps = ChecklistBaseProps & (
  | { variant: 'form'; savedOptions: readonly ChecklistOption[] | undefined }
  | { variant?: 'compact'; savedOptions?: undefined }
);

interface ChecklistBaseProps {
  options: readonly ChecklistOption[];
  selectedIds: readonly string[];
  onChange: (values: string[]) => void;
  ariaLabel: string;
  inMenu?: boolean;
  selectionMode?: 'single' | 'multiple';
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
 * @param props.savedOptions - The edited record's saved choices, always offered; undefined for a new record or when options always include them.
 * @param props.selectedIds - IDs of the checked choices.
 * @param props.onChange - Receives the full updated selection, including checked choices outside the visible list.
 * @param props.inMenu - Uses checkbox menu items; the caller supplies the surrounding menu and its keyboard navigation.
 * @param props.selectionMode - Single-choice activation replaces the selection with that choice. Defaults to multiple.
 * @param props.search - Includes live filtering; choose once for the mounted checklist.
 * @param props.dynamicItems - Reveals 25 choices at a time as the user scrolls or tabs.
 * @param props.loading - Shows a loading status in place of the choices.
 * @param props.error - Shows an alert in place of the choices, such as a load failure with its retry action.
 * @param props.emptyMessage - Shown in place of the choices when there are none.
 * @example <Checklist options={cycles} selectedIds={['fall']} onChange={selectCycleIds} ariaLabel="Cycles" /> // checking Spring sends ['fall', 'spring']
 */
export default function Checklist({
  options,
  savedOptions,
  selectedIds,
  onChange,
  ariaLabel,
  inMenu = false,
  selectionMode = 'multiple',
  variant = 'compact',
  dynamicItems = false,
  search: searchEnabled = false,
  loading = false,
  error,
  emptyMessage,
}: ChecklistProps) {
  const choices = loading ? [] : withSavedOptions(options, savedOptions);
  const {
    containerRef: itemsRef,
    setSearch,
    items,
    loadMoreAfter: loadMoreItems,
    handleScroll,
  } = useListItems({
    options: choices,
    dynamicItems,
    searchEnabled,
  });

  if (loading) return <p className="checklist-empty" role="status">Loading…</p>;
  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (choices.length === 0 && emptyMessage) return <p className="checklist-empty">{emptyMessage}</p>;

  return (
    <div
      className={`checklist ${variant}${dynamicItems ? ' dynamic' : ''}`}
      role="group"
      aria-label={ariaLabel}
    >
      {searchEnabled && (
        <SearchInput
          className="checklist-search"
          label={`Search ${ariaLabel}`}
          placeholder="Search…"
          onChange={setSearch}
        />
      )}
      <div className="checklist-items" ref={itemsRef} onScroll={handleScroll}>
        {items.map((option, index) => {
          const checked = selectedIds.includes(option.id);
          const isLastItem = index === items.length - 1;
          const toggledIds = checked ? selectedIds.filter(id => id !== option.id) : [...selectedIds, option.id];
          const nextIds = selectionMode === 'single' ? [option.id] : toggledIds;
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
              onClick={() => onChange(nextIds)}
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
                onChange={() => onChange(nextIds)}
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
