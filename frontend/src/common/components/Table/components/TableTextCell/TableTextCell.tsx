import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ApiError, NetworkError } from '../../../../../http/errors';
import './TableTextCell.css';

interface TableTextPreviewProps {
  value: string;
}

/**
 * Displays a single-line truncated preview for text cells so multi-line values keep row heights uniform.
 * @example <TableTextPreview value={row.note} />
 */
export function TableTextPreview({ value }: TableTextPreviewProps) {
  const collapsed = value.replace(/\s*\r?\n\s*/g, ' ');
  return <span className="table-text-preview">{collapsed}</span>;
}

interface TableTextOverlayProps {
  value: string;
}

/**
 * Displays the complete multi-line text value inside a cell overlay.
 * @example <TableTextOverlay value={row.note} />
 */
export function TableTextOverlay({ value }: TableTextOverlayProps) {
  return <div className="table-text-overlay">{value}</div>;
}

interface TableTextAreaEditorProps {
  value: string;
  ariaLabel: string;
  placeholder?: string;
  onSave: (nextValue: string) => Promise<void>;
  onClose: (options?: { restoreFocus?: boolean }) => void;
}

/**
 * Inline textarea editor for table cell overlays.
 * Enter saves, Shift+Enter inserts a newline, Escape cancels, and blur auto-saves.
 * Failed saves keep the editor open with the user's draft and an inline error message.
 * @example <TableTextAreaEditor ariaLabel="Edit note" value={row.note} onSave={save} onClose={close} />
 */
export function TableTextAreaEditor({
  value,
  ariaLabel,
  placeholder,
  onSave,
  onClose,
}: TableTextAreaEditorProps) {
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const draftRef = useRef(value);
  const savingRef = useRef(false);
  const cancelledRef = useRef(false);
  const failedDraftRef = useRef<string | null>(null);
  draftRef.current = draft;

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus();
    const end = textarea.value.length;
    textarea.setSelectionRange(end, end);
    resizeToContent(textarea);
  }, []);

  useLayoutEffect(() => {
    if (textareaRef.current) resizeToContent(textareaRef.current);
  }, [draft]);

  const commitSave = useCallback(async (restoreFocus: boolean) => {
    if (savingRef.current || cancelledRef.current) return;
    const nextValue = draftRef.current;
    if (failedDraftRef.current === nextValue) return;

    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave(nextValue);
      if (!cancelledRef.current) onClose({ restoreFocus });
    } catch (err) {
      if (!cancelledRef.current) {
        failedDraftRef.current = nextValue;
        setError(formatSaveError(err));
      }
    } finally {
      savingRef.current = false;
      if (!cancelledRef.current) setSaving(false);
    }
  }, [onClose, onSave]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelledRef.current = true;
      onClose({ restoreFocus: true });
      return;
    }

    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void commitSave(true);
    }
  };

  return (
    <div className="table-text-editor">
      <textarea
        ref={textareaRef}
        className="table-text-editor-input"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={draft}
        disabled={saving}
        onChange={event => {
          failedDraftRef.current = null;
          setError(null);
          setDraft(event.target.value);
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => void commitSave(false)}
      />
      {saving && <div className="table-text-editor-status" role="status">Saving…</div>}
      {error && <div className="table-text-editor-error" role="alert">{error}</div>}
    </div>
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

/**
 * Chooses safe user-facing inline error wording from HTTP status, typed details, or network failures.
 * Never surfaces raw backend diagnostics from 5xx or unexpected errors.
 * @example formatSaveError(apiError)
 */
function formatSaveError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return error.details?.[0]?.message ?? 'Please check this value and try again.';
    }
    if (error.status === 403) return 'You do not have permission to edit this entry.';
    if (error.status === 404) return 'This entry is no longer available.';
    return 'Unable to save changes. Please try again.';
  }
  if (error instanceof NetworkError) return error.message;
  return 'Unable to save changes. Please try again.';
}
