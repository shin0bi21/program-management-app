import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INFINITE_SCROLL_ROOT_MARGIN } from '../../table.utils';
import TableInfiniteScroll from './TableInfiniteScroll';

describe('TableInfiniteScroll', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('loads the next page when its sentinel intersects and disconnects on cleanup', () => {
    let notify: IntersectionObserverCallback | undefined;
    const observe = vi.fn<IntersectionObserver['observe']>();
    const disconnect = vi.fn<IntersectionObserver['disconnect']>();
    const root = document.createElement('div');
    vi.stubGlobal('IntersectionObserver', vi.fn(function (
      callback: IntersectionObserverCallback,
      options?: IntersectionObserverInit,
    ) {
      notify = callback;
      expect(options).toEqual({ root, rootMargin: INFINITE_SCROLL_ROOT_MARGIN });
      return { observe, disconnect };
    }));
    const onLoadNextPage = vi.fn<() => void>();
    const { container, rerender, unmount } = render(
      <TableInfiniteScroll
        rootRef={{ current: root }}
        dataLength={1}
        hasNextPage
        loadingNextPage={false}
        refreshing={false}
        onLoadNextPage={onLoadNextPage}
      />,
    );

    expect(observe).toHaveBeenCalledWith(container.querySelector('.table-scroll-sentinel'));
    act(() => notify?.(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ));
    expect(onLoadNextPage).toHaveBeenCalledOnce();

    rerender(
      <TableInfiniteScroll
        rootRef={{ current: root }}
        dataLength={2}
        hasNextPage
        loadingNextPage={false}
        refreshing={false}
        onLoadNextPage={onLoadNextPage}
      />,
    );
    expect(disconnect).toHaveBeenCalledOnce();
    expect(observe).toHaveBeenCalledTimes(2);

    unmount();
    expect(disconnect).toHaveBeenCalledTimes(2);
  });

  it('observes only while another page exists and nothing is loading, and shows loading status', () => {
    const observer = vi.fn<typeof IntersectionObserver>();
    vi.stubGlobal('IntersectionObserver', observer);
    const root = document.createElement('div');
    const onLoadNextPage = vi.fn<() => void>();
    const { rerender } = render(
      <TableInfiniteScroll
        rootRef={{ current: root }}
        dataLength={1}
        hasNextPage={false}
        loadingNextPage={false}
        refreshing={false}
        onLoadNextPage={onLoadNextPage}
      />,
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    rerender(
      <TableInfiniteScroll
        rootRef={{ current: root }}
        dataLength={1}
        hasNextPage
        loadingNextPage={false}
        refreshing
        onLoadNextPage={onLoadNextPage}
      />,
    );
    rerender(
      <TableInfiniteScroll
        rootRef={{ current: root }}
        dataLength={1}
        hasNextPage
        loadingNextPage
        refreshing={false}
        onLoadNextPage={onLoadNextPage}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Loading more…');
    expect(observer).not.toHaveBeenCalled();
    expect(onLoadNextPage).not.toHaveBeenCalled();
  });
});
