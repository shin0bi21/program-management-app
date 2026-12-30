// Scope: verifies message placement, presentation, actions, and dismissal behavior.
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import MessageOverlay, { type MessageItem } from './MessageOverlay';

describe('MessageOverlay', () => {
  it('renders nothing when no errors are present', () => {
    render(<MessageOverlay messages={[null, undefined, false, '']} />);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('leaves its component for the shared layer unless inline, and clears on unmount', () => {
    const view = render(<>
      <MessageOverlay messages={['Unable to load tasks.']} />
      <MessageOverlay messages={['Unable to load hours.']} />
      <MessageOverlay inline messages={['Could not save changes.']} />
    </>);

    const [saveAlert, taskAlert, hoursAlert] = ['Could not save changes.', 'Unable to load tasks.', 'Unable to load hours.']
      .map(message => screen.getByText(message).closest('[role="alert"]'));
    expect(view.container).toContainElement(saveAlert as HTMLElement);
    expect(view.container).not.toContainElement(taskAlert as HTMLElement);
    expect(taskAlert?.parentElement).toBe(hoursAlert?.parentElement);

    view.unmount();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('groups multiple unique errors in their supplied order', () => {
    render(<MessageOverlay messages={[
      'Unable to load tasks.',
      'Unable to load preferences.',
      'Unable to load tasks.',
    ]} />);

    expect(within(screen.getByRole('alert')).getAllByRole('listitem').map(item => item.textContent)).toEqual([
      'Unable to load tasks.',
      'Unable to load preferences.',
    ]);
  });

  it('runs an error action and supports dismissal', () => {
    const retry = vi.fn<NonNullable<MessageItem['action']>['onClick']>();
    render(<MessageOverlay messages={[{
      message: 'Unable to load calendar.',
      details: 'The selected calendar range could not be loaded.',
      action: { label: 'Retry', onClick: retry },
    }]} />);

    fireEvent.click(screen.getByText('Details'));
    expect(screen.getByText('The selected calendar range could not be loaded.')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss messages' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('reappears when the active error messages change', () => {
    const view = render(<MessageOverlay messages={['Unable to load tasks.']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss messages' }));

    view.rerender(<MessageOverlay messages={['Unable to load preferences.']} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load preferences.');
  });

  it('presents a warning with a disabled pending action', () => {
    const refresh = vi.fn<NonNullable<MessageItem['action']>['onClick']>();
    const warning = {
      message: 'This table’s data is out of order.', severity: 'warning' as const,
      action: { label: 'Refresh', onClick: refresh, disabled: true },
    };
    const view = render(<MessageOverlay messages={[warning]} />);

    expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(refresh).not.toHaveBeenCalled();

    view.rerender(<MessageOverlay messages={[{ ...warning, action: { ...warning.action, disabled: false } }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('groups errors and warnings with their own actions and removes duplicates of the same severity', () => {
    render(<MessageOverlay messages={[
      { message: 'Unable to load records.', action: { label: 'Retry', onClick: vi.fn() } },
      [
        { message: 'Unable to load records.' },
        { message: 'Unable to load records.', severity: 'warning', action: { label: 'Refresh', onClick: vi.fn() } },
      ],
    ]} />);

    const items = within(screen.getByRole('alert')).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByRole('button', { name: 'Retry' })).toBeVisible();
    expect(within(items[1]).getByRole('button', { name: 'Refresh' })).toBeVisible();
  });

  it('keeps equivalent messages dismissed and resets dismissal when severity changes or messages clear', () => {
    const view = render(<MessageOverlay messages={['Check the view.']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss messages' }));

    view.rerender(<MessageOverlay messages={['Check the view.']} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    view.rerender(<MessageOverlay messages={[{ message: 'Check the view.', severity: 'warning' }]} />);
    expect(screen.getByRole('status')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss messages' }));
    view.rerender(<MessageOverlay messages={['Check the view.']} />);
    view.rerender(<MessageOverlay messages={[{ message: 'Check the view.', severity: 'warning' }]} />);
    expect(screen.getByRole('status')).toBeVisible();
  });

  it('omits the dismiss button for pending and success statuses', () => {
    const view = render(<MessageOverlay messages={[{ message: 'Saving...', severity: 'pending' }]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Saving...');
    expect(screen.queryByRole('button', { name: 'Dismiss messages' })).not.toBeInTheDocument();

    view.rerender(<MessageOverlay messages={[{ message: 'Saved successfully.', severity: 'success' }]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Saved successfully.');
    expect(screen.queryByRole('button', { name: 'Dismiss messages' })).not.toBeInTheDocument();
  });
});
