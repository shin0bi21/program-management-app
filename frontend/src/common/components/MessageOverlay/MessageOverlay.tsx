import { useEffect, useMemo, useState } from 'react';

import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import './MessageOverlay.css';

type MessageTone = 'error' | 'warning' | 'pending' | 'success';

export interface MessageItem {
  message: string;
  severity?: MessageTone;
  details?: string;
  action?: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
  };
}

export type MessageValue = string | MessageItem | readonly MessageItem[] | null | undefined | false;

interface MessageOverlayProps {
  messages: readonly MessageValue[];
  dismissLabel?: string;
  inline?: boolean;
}

/**
 * Displays messages with optional recovery actions.
 * @param props.messages - Message text, detailed messages, or groups from different page areas.
 * Empty entries are ignored; the first item for each text/severity pair wins. The group
 * announces as an alert if any error is present, otherwise as status. Dismissal tracks
 * severity, text, details, and action labels; clearing all messages resets it. Callers
 * supply user-facing copy and handle action requests, failures, and pending state.
 * @param props.inline - Keeps the message within the content layout instead of positioning it above.
 * @example <MessageOverlay messages={[loadError, { message: 'Order changed', severity: 'warning', action: refreshAction }]} />
 */
export default function MessageOverlay({ messages, dismissLabel = 'Dismiss messages', inline = false }: MessageOverlayProps) {
  const [dismissedSignature, setDismissedSignature] = useState<string | null>(null);
  const visibleMessages = useMemo(() => {
    const items: MessageItem[] = [];
    for (const value of messages) {
      if (!value) continue;

      let group: readonly MessageItem[];
      if (typeof value === 'string') {
        group = [{ message: value }];
      } else if ('message' in value) {
        group = [value];
      } else {
        group = value;
      }

      for (const item of group) {
        if (!item.message) continue;
        const severity = item.severity ?? 'error';
        if (!items.some(current => current.message === item.message && (current.severity ?? 'error') === severity)) {
          items.push(item);
        }
      }
    }

    return items;
  }, [messages]);
  const signature = visibleMessages.length ? JSON.stringify(visibleMessages.map(item => [
    item.severity ?? 'error', item.message, item.details ?? '', item.action?.label ?? '',
  ])) : '';
  const tone = (['error', 'warning', 'pending', 'success'] as const)
    .find(severity => visibleMessages.some(item => (item.severity ?? 'error') === severity));

  useEffect(() => {
    if (dismissedSignature && signature !== dismissedSignature) setDismissedSignature(null);
  }, [dismissedSignature, signature]);

  if (!visibleMessages.length || signature === dismissedSignature) return null;

  const classes = ['message-overlay', tone, inline && 'inline'];
  if (tone === 'warning') classes.push('text-warning');
  if (tone === 'pending') classes.push('text-info');

  return <div
    className={classes.filter(Boolean).join(' ')}
    role={tone === 'error' ? 'alert' : 'status'}
  >
    {(tone === 'error' || tone === 'warning') && <button
      type="button"
      className="close"
      aria-label={dismissLabel}
      onClick={() => setDismissedSignature(signature)}
    >×</button>}
    {tone === 'pending' && <LoadingSpinner size="sm" />}
    {visibleMessages.length === 1
      ? <MessageContent item={visibleMessages[0]} />
      : <ul>{visibleMessages.map(item => <li key={`${item.severity ?? 'error'}:${item.message}`}>
        <MessageContent item={item} />
      </li>)}</ul>}
  </div>;
}

/**
 * Renders one message's text, optional expandable details, and controlled action.
 * @param item - A message whose action callback and disabled state are controlled by the caller.
 * @example An item with action { label: 'Retry', onClick: retry } displays a Retry button.
 */
function MessageContent({ item }: { item: MessageItem }) {
  return <div className={item.severity === 'warning' ? 'content warning text-warning' : 'content'}>
    <div>
      <span>{item.message}</span>
      {item.details && <details>
        <summary>Details</summary>
        <p>{item.details}</p>
      </details>}
    </div>
    {item.action && <button
      type="button"
      className="action"
      disabled={item.action.disabled}
      onClick={item.action.onClick}
    >{item.action.label}</button>}
  </div>;
}
