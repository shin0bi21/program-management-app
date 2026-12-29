import { useRef, type KeyboardEvent } from 'react';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import FloatingMenuPanel from '../FloatingMenu/FloatingMenuPanel';
import { useFloatingMenu } from '../FloatingMenu/hooks/useFloatingMenu';
import { withSavedOptions } from '../../utils/savedOptions';
import SearchInput from '../SearchInput/SearchInput';
import { useSelectOptions } from './hooks/useSelectOptions';
import type { FloatingSelectOption, FloatingSelectOptionAction } from './types';
import './FloatingSelect.css';

interface FloatingSelectProps {
  id: string;
  value: string;
  options: readonly FloatingSelectOption[];
  /** The edited record's saved choice, always offered; undefined for a new record or a fixed list of options. */
  savedOption: FloatingSelectOption | undefined;
  onChange?: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'false' | 'true';
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  action?: {
    label: string;
    onSelect: () => void;
  };
  optionActions?: (option: FloatingSelectOption) => FloatingSelectOptionAction[];
}

/**
 * Displays a single-choice field whose form input doubles as the live search field.
 * Uses useSelectOptions (backed by useListItems) for 25-item bidirectional scroll batching around the selection.
 * @example <FloatingSelect id="program" value={programId} options={programOptions}
 *   savedOption={task && { id: task.programId, label: task.program }} onChange={setProgramId} />
 */
export default function FloatingSelect({
  id,
  value,
  options,
  savedOption,
  onChange,
  placeholder = 'Select an option',
  ariaLabel,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  disabled = false,
  loading = false,
  className,
  action,
  optionActions,
}: FloatingSelectProps) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const width = anchorRef.current?.getBoundingClientRect().width;
  const { isOpen, open, close, position, menuRef } = useFloatingMenu(
    anchorRef,
    { side: 'bottom', align: 'start' },
    { widthEstimate: width ?? 240, heightEstimate: 260 },
  );
  const choices = loading ? [] : withSavedOptions(options, savedOption && [savedOption]);
  const {
    search,
    changeSearch,
    matches,
    visibleMatches,
    windowStart,
    activeIndex,
    activeOption,
    activeId,
    listId,
    listRef,
    handleScroll,
    setActiveValue,
    moveActiveOption,
  } = useSelectOptions({ id, value, options: choices, isOpen });

  const selected = choices.find(option => option.id === value);
  const displayValue = isOpen && !loading ? search : selected?.label ?? '';
  const actions = activeOption && optionActions ? optionActions(activeOption) : [];
  const input = anchorRef.current?.querySelector('input');
  const label = ariaLabel ?? (Array.from(input?.labels ?? []).map(item => item.textContent).join(' ') || placeholder);
  const unavailable = disabled || loading || !onChange;

  const openChoices = () => {
    if (isOpen) return;
    changeSearch('');
    setActiveValue(value);
    open();
  };

  const dismiss = () => {
    close();
    input?.focus();
  };

  const select = (optionId: string) => {
    onChange?.(optionId);
    dismiss();
  };

  const runAction = (onAction: () => void) => {
    dismiss();
    onAction();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.key === 'Tab') return;
    if (event.key === 'Escape' && !isOpen) return;
    event.stopPropagation();

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (isOpen) moveActiveOption(event.key === 'ArrowDown' ? 1 : -1);
      else openChoices();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!isOpen) openChoices();
      else if (activeOption) select(activeOption.id);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      dismiss();
    }
  };

  /** Connects the inline field to actions in the portalled popup. */
  const handleTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!isOpen || event.key !== 'Tab') return;
    const firstAction = menuRef.current?.querySelector('button:not(:disabled)');
    if (!event.shiftKey && firstAction instanceof HTMLButtonElement) {
      event.preventDefault();
      firstAction.focus();
    } else {
      close();
    }
  };

  return (
    <>
      <div
        ref={anchorRef}
        className="floating-select-field"
        onKeyDown={handleTab}
        onBlur={event => {
          const next = event.relatedTarget;
          if (next instanceof Node && (anchorRef.current?.contains(next) || menuRef.current?.contains(next))) return;
          close();
        }}
      >
        <SearchInput
          id={id}
          type="search"
          role="combobox"
          label={ariaLabel}
          autoComplete="off"
          className={`floating-select-trigger floating-select-search${className ? ` ${className}` : ''}`}
          value={displayValue}
          showClear={false}
          placeholder={loading ? 'Loading…' : placeholder}
          disabled={unavailable}
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls={isOpen ? listId : undefined}
          aria-activedescendant={isOpen ? activeId : undefined}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          onFocus={event => event.currentTarget.select()}
          onClick={openChoices}
          onChange={text => {
            changeSearch(text);
            if (!isOpen) open();
          }}
          onKeyDown={handleKeyDown}
        />
        <FontAwesomeIcon icon={faChevronDown} className="floating-select-chevron" aria-hidden="true" />
      </div>
      {position && !unavailable && (
        <FloatingMenuPanel
          menuRef={menuRef}
          position={position}
          onClose={dismiss}
          keyboardMode="form"
          ariaLabel={label}
          width={width}
          className="floating-select-menu"
        >
          {action && (
            <button
              type="button"
              className="floating-menu-action floating-select-action"
              onClick={() => runAction(action.onSelect)}
            >
              {action.label}
            </button>
          )}
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            className="floating-select-options"
            onScroll={handleScroll}
          >
            {visibleMatches.map((option, offset) => {
              const index = windowStart + offset;
              return (
                <div
                  key={option.id}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={option.id === value}
                  className={`floating-select-option${index === activeIndex ? ' active' : ''}${option.className ? ` ${option.className}` : ''}`}
                  onPointerMove={() => setActiveValue(option.id)}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => select(option.id)}
                >
                  {option.label}
                </div>
              );
            })}
          </div>
          {matches.length === 0 && (
            <span role="status" className="floating-select-empty">No matching options.</span>
          )}
          {activeOption && actions.length > 0 && (
            <div className="floating-select-option-actions" role="group" aria-label={`Actions for ${activeOption.label}`}>
              {actions.map(optionAction => (
                <button
                  key={optionAction.label}
                  type="button"
                  aria-label={`${optionAction.label} ${activeOption.label}`}
                  className={`floating-menu-action floating-select-option-action${optionAction.variant === 'danger' ? ' danger' : ''}`}
                  onClick={() => runAction(optionAction.onSelect)}
                >
                  {optionAction.icon ?? optionAction.label}
                </button>
              ))}
            </div>
          )}
        </FloatingMenuPanel>
      )}
    </>
  );
}
