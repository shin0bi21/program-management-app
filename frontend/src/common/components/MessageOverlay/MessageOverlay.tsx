import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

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
  inline?: boolean;
}

// Shared by every page and outside the React tree, so any component can show messages without a provider.
const messageLayer = document.createElement('div');
messageLayer.className = 'message-layer';
document.body.append(messageLayer);

/**
 * Displays a component's messages, with optional recovery actions, in the app-level message layer.
 * The component owns when its messages show and what their actions do; they leave the layer when it unmounts.
 * @param props.messages - Message text, detailed messages, or groups of messages.
 * Empty entries are ignored; the first item for each text/severity pair wins. The group
 * announces as an alert if any error is present, otherwise as status. Dismissal tracks
 * severity, text, details, and action labels; clearing all messages resets it. Callers
 * supply user-facing copy and handle action requests, failures, and pending state.
 * @param props.inline - Shows the messages in place. Use inside modals, whose focus trap keeps
 * keyboard users from reaching the layer.
 * @example <MessageOverlay messages={[loadError, { message: 'Order changed', severity: 'warning', action: refreshAction }]} />
 */
export default function MessageOverlay({ messages, inline = false }: MessageOverlayProps) {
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

  const classes = ['message-overlay', tone];
  if (tone === 'warning') classes.push('text-warning');
  if (tone === 'pending') classes.push('text-info');

  let role: 'alert' | 'status' | undefined = 'status';
  if (tone === 'error') role = 'alert';
  // A pending message's spinner announces itself.
  if (tone === 'pending') role = undefined;

  const overlay = <div
    className={classes.filter(Boolean).join(' ')}
    role={role}
  >
    {(tone === 'error' || tone === 'warning') && <button
      type="button"
      className="close"
      aria-label="Dismiss messages"
      onClick={() => setDismissedSignature(signature)}
    >×</button>}
    {visibleMessages.length === 1
      ? <MessageContent item={visibleMessages[0]} />
      : <ul>{visibleMessages.map(item => <li key={`${item.severity ?? 'error'}:${item.message}`}>
        <MessageContent item={item} />
      </li>)}</ul>}
  </div>;

  return inline ? overlay : createPortal(overlay, messageLayer);
}

/**
 * Renders one message's text, optional expandable details, and controlled action.
 * A pending message is the loading spinner with its text.
 * @param item - A message whose action callback and disabled state are controlled by the caller.
 * @example An item with action { label: 'Retry', onClick: retry } displays a Retry button.
 */
function MessageContent({ item }: { item: MessageItem }) {
  if (item.severity === 'pending') return <LoadingSpinner inline label={item.message} />;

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
