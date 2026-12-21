import { useLayoutEffect, useRef, type FocusEvent, type KeyboardEvent } from 'react';
import type { TableCellEditorContext } from '../../../../../../../common/components/Table/Table.types';
import { useProgramCategoryReferences } from '../../../../../../../common/features/referenceData/hooks/useReferenceData';
import type { Hours } from '../../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';

interface HoursCategoryEditorProps {
  context: TableCellEditorContext<Hours>;
  onSave: (category: Hours['category']) => Promise<unknown>;
}

/**
 * Displays only the categories enabled for the row's program inside the single cell overlay.
 * @example <HoursCategoryEditor context={context} onSave={category => patch(row, { category })} />
 */
export default function HoursCategoryEditor({ context, onSave }: HoursCategoryEditorProps) {
  const { data: categories = [], isLoading, error } = useProgramCategoryReferences(context.row.programId);
  const listRef = useRef<HTMLDivElement>(null);
  const hasOptions = !isLoading && !error && categories.length > 0;

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const selected = list.querySelector<HTMLButtonElement>('[aria-checked="true"]');
    const first = list.querySelector<HTMLButtonElement>('button[role="menuitemradio"]');
    (selected ?? first ?? list).focus({ preventScroll: true });
  }, [categories, error, isLoading]);

  const choose = (category: Hours['category'], restoreFocus: boolean) => {
    if (context.disabled) return;
    if (category === context.row.category) {
      context.cancel({ restoreFocus });
      return;
    }
    void context.save(async () => { await onSave(category); }, { restoreFocus });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      context.cancel({ restoreFocus: true });
      return;
    }

    const buttons = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('button[role="menuitemradio"]:not(:disabled)') ?? []);
    if (buttons.length === 0) return;

    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex = -1;
    if (event.key === 'ArrowDown') nextIndex = currentIndex < buttons.length - 1 ? currentIndex + 1 : 0;
    else if (event.key === 'ArrowUp') nextIndex = currentIndex > 0 ? currentIndex - 1 : buttons.length - 1;

    if (nextIndex >= 0) {
      event.preventDefault();
      buttons[nextIndex].focus();
    } else if (event.key === 'Enter' && currentIndex >= 0) {
      event.preventDefault();
      const category = buttons[currentIndex].dataset.category as Hours['category'] | undefined;
      if (category) choose(category, true);
    }
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (context.disabled) return;
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      context.cancel({ restoreFocus: false });
    }
  };

  return (
    <div
      ref={listRef}
      role="menu"
      aria-label="Edit category"
      tabIndex={hasOptions ? undefined : -1}
      className="floating-select-options"
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
    >
      {isLoading && <div className="floating-select-empty" role="status">Loading…</div>}
      {!isLoading && error && <div className="floating-select-empty" role="alert">Unable to load categories.</div>}
      {hasOptions && categories.map(category => (
        <button
          key={category.id}
          type="button"
          role="menuitemradio"
          data-category={category.id}
          aria-checked={category.id === context.row.category}
          disabled={context.disabled}
          className="floating-select-option"
          onClick={() => choose(category.id, false)}
        >
          {category.name}
        </button>
      ))}
      {!isLoading && !error && categories.length === 0 && (
        <span className="floating-select-empty">No options available</span>
      )}
    </div>
  );
}
