// Scope: verifies child-owned failures are reported to and cleared from the page owner.
import { render } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';

import { PageMessageContext } from './pageMessageContext';
import usePageMessageReporter, { type PageMessageChangeHandler } from './usePageMessageReporter';

describe('usePageMessageReporter', () => {
  it('gives the explicit callback sole ownership of reporting and cleanup', () => {
    const onMessageChange = vi.fn<PageMessageChangeHandler>();
    const reportToPage = vi.fn();
    const view = render(
      <PageMessageContext.Provider value={reportToPage}>
        <Reporter message="Could not load records." onMessageChange={onMessageChange} />
      </PageMessageContext.Provider>,
    );

    expect(onMessageChange).toHaveBeenLastCalledWith({
      message: 'Could not load records.',
      action: undefined,
    });

    view.unmount();
    expect(onMessageChange).toHaveBeenLastCalledWith(null);
    expect(reportToPage).not.toHaveBeenCalled();
  });

  it('retains failures alongside a refresh warning and updates pending action state', () => {
    const onMessageChange = vi.fn<PageMessageChangeHandler>();
    const onRefresh = vi.fn<() => void>();
    const retry = vi.fn<NonNullable<Parameters<typeof usePageMessageReporter>[2]>['onClick']>();
    function Messages({ message, refreshing }: { message: string | null; refreshing: boolean }) {
      usePageMessageReporter(onMessageChange, message, { label: 'Retry', onClick: retry }, {
        severity: 'warning',
        message: 'This table’s data is out of order.',
        action: { label: 'Refresh', onClick: onRefresh, disabled: refreshing },
      });
      return null;
    }
    const view = render(<Messages message="Could not load records." refreshing={false} />);

    expect(onMessageChange).toHaveBeenLastCalledWith([
      { message: 'Could not load records.', action: { label: 'Retry', onClick: retry } },
      expect.objectContaining({ severity: 'warning', action: { label: 'Refresh', onClick: onRefresh, disabled: false } }),
    ]);
    const reports = onMessageChange.mock.calls.length;
    view.rerender(<Messages message="Could not load records." refreshing={false} />);
    expect(onMessageChange).toHaveBeenCalledTimes(reports);

    view.rerender(<Messages message={null} refreshing />);
    expect(onMessageChange).toHaveBeenLastCalledWith(expect.objectContaining({
      severity: 'warning', action: { label: 'Refresh', onClick: onRefresh, disabled: true },
    }));

    view.unmount();
    expect(onMessageChange).toHaveBeenLastCalledWith(null);
  });
});

function Reporter({ message, onMessageChange }: {
  message: string | null;
  onMessageChange: Mock<PageMessageChangeHandler>;
}) {
  usePageMessageReporter(onMessageChange, message);
  return null;
}
