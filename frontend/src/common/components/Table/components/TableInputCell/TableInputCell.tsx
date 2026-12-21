import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { TableCellEditorContext } from '../../Table.types';
import './TableInputCell.css';

export type TableInputType = 'text' | 'number' | 'date';

interface TableInputPreviewProps {
  value: string;
}

/**
 * Displays a single-line truncated preview so multi-line text keeps row heights uniform.
 * @example <TableInputPreview value={row.note} />
 */
export function TableInputPreview({ value }: TableInputPreviewProps) {
  const collapsed = value.replace(/\s*\r?\n\s*/g, ' ');
  return <span className="table-input-preview">{collapsed}</span>;
}

interface TableInputOverlayProps {
  value: string;
}

/**
 * Displays the complete multi-line text value inside a cell overlay.
 * @example <TableInputOverlay value={row.note} />
 */
export function TableInputOverlay({ value }: TableInputOverlayProps) {
  return <div className="table-input-overlay">{value}</div>;
}

interface BaseTableInputEditorProps<T = unknown> {
  value: string;
  ariaLabel: string;
  placeholder?: string;
  context: TableCellEditorContext<T>;
  validate?: (nextValue: string) => string | null;
  onSave: (nextValue: string) => Promise<unknown>;
}

type TableInputEditorProps<T = unknown> = BaseTableInputEditorProps<T> & (
  | { type: 'text'; step?: never; min?: never; max?: never }
  | { type: 'number' | 'date'; step?: string | number; min?: string | number; max?: string | number }
);

/**
 * Unified inline cell editor rendered inside TableCellOverlay for text, number, and date fields.
 * Uses an auto-growing textarea for type="text" (Shift+Enter inserts a newline) and an input for number/date.
 * Saving state and errors are owned and displayed by TableCellOverlay.
 * @example <TableInputEditor type="number" step="any" context={context} ariaLabel="Edit hours" value={String(row.hours)} onSave={...} />
 */
export function TableInputEditor<T>({
  type,
  value,
  ariaLabel,
  placeholder,
  step,
  min,
  max,
  context,
  validate,
  onSave,
}: TableInputEditorProps<T>) {
  const [draft, setDraft] = useState(value);
  const initialValueRef = useRef(value);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const failedRef = useRef<string | null>(null);
  const cancelledRef = useRef(false);
  const isText = type === 'text';

  useLayoutEffect(() => {
    if (isText) {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      const end = textarea.value.length;
      textarea.setSelectionRange(end, end);
      resizeToContent(textarea);
      return;
    }

    const input = inputRef.current;
    if (!input) return;
    input.focus();
    if (type === 'date') {
      try {
        input.showPicker?.();
      } catch {
        // Ignore browsers that block showPicker outside direct user gestures.
      }
      return;
    }
    input.select();
  }, [isText, type]);

  useLayoutEffect(() => {
    if (isText && textareaRef.current) resizeToContent(textareaRef.current);
  }, [draft, isText]);

  const submit = (source: 'enter' | 'blur') => {
    if (context.disabled || cancelledRef.current) return;
    if (source === 'blur' && failedRef.current === draft) return;

    const restoreFocus = source === 'enter';
    if (draft === initialValueRef.current) {
      cancelledRef.current = true;
      context.cancel({ restoreFocus });
      return;
    }

    const validationError = validate?.(draft);
    if (validationError) {
      failedRef.current = draft;
      context.setError(validationError);
      return;
    }

    void context.save(async () => { await onSave(draft); }, { restoreFocus }).then(saved => {
      if (!saved) failedRef.current = draft;
    });
  };

  const handleChange = (nextValue: string) => {
    failedRef.current = null;
    context.setError(null);
    setDraft(nextValue);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelledRef.current = true;
      context.cancel({ restoreFocus: true });
      return;
    }

    if (event.key === 'Enter' && !(isText && event.shiftKey) && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit('enter');
    }
  };

  if (isText) {
    return (
      <textarea
        ref={textareaRef}
        className="table-input-editor-field multiline"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={draft}
        disabled={context.disabled}
        onChange={event => handleChange(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => submit('blur')}
      />
    );
  }

  return (
    <input
      ref={inputRef}
      className="table-input-editor-field"
      type={type}
      aria-label={ariaLabel}
      placeholder={placeholder}
      step={step}
      min={min}
      max={max}
      value={draft}
      disabled={context.disabled}
      onChange={event => handleChange(event.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={() => submit('blur')}
    />
  );
}

/**
 * Expands the textarea height to match its text while respecting CSS max-height bounds.
 * @example resizeToContent(textareaEl)
 */
function resizeToContent(textarea: HTMLTextAreaElement) {
  textarea.style.height = 'auto';
  textarea.style.height = `${textarea.scrollHeight}px`;
}
