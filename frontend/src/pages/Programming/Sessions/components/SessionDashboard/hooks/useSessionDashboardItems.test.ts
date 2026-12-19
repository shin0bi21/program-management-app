import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../../tests/factories/session';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import useSessionDashboardItems from './useSessionDashboardItems';

interface ExampleItem {
  id: string;
  label: string;
}

const session = makeProgramSession();
const nextSession = makeProgramSession({ id: 'session-2' });
const item: ExampleItem = { id: 'item-1', label: 'Initial' };

type DashboardItemsOptions = Parameters<typeof useSessionDashboardItems<ExampleItem, { label: string }>>[0];

const load = vi.fn<DashboardItemsOptions['load']>();
const saveItem = vi.fn<DashboardItemsOptions['saveItem']>();
const deleteItem = vi.fn<DashboardItemsOptions['deleteItem']>();

describe('useSessionDashboardItems', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    load.mockResolvedValue([item]);
    saveItem.mockResolvedValue(item);
    deleteItem.mockResolvedValue(undefined);
  });

  it('saves created and edited items through saveItem and reloads the active session query', async () => {
    const { result } = renderDashboardItems();
    await waitFor(() => expect(result.current.query.data).toEqual([item]));

    await act(async () => result.current.save({ label: 'Added' }));
    expect(saveItem).toHaveBeenLastCalledWith(session.id, { label: 'Added' }, null);

    await act(async () => result.current.save({ label: 'Updated' }, item));
    expect(saveItem).toHaveBeenLastCalledWith(session.id, { label: 'Updated' }, item);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('keeps a confirmed deletion out of the cache when refresh fails', async () => {
    const other: ExampleItem = { id: 'item-2', label: 'Other' };
    load.mockResolvedValue([item, other]);
    const { result, client } = renderDashboardItems();
    await waitFor(() => expect(result.current.query.data).toEqual([item, other]));
    let failRefresh!: (error: Error) => void;
    load.mockReturnValue(new Promise((_, reject) => { failRefresh = reject; }));
    let deletion!: Promise<void>;

    act(() => { deletion = result.current.remove(item); });

    await waitFor(() => expect(result.current.query.data).toEqual([other]));

    await act(async () => {
      failRefresh(new Error('Refresh failed'));
      await deletion;
    });

    expect(deleteItem).toHaveBeenCalledWith(session.id, item.id);
    expect(client.getQueryState(['sessions', session.id, 'notes'])).toMatchObject({
      data: [other],
      error: new Error('Refresh failed'),
      status: 'error',
    });
  });

  it('ignores a delete completion after the selected session changes', async () => {
    let resolveDelete!: () => void;
    deleteItem.mockReturnValue(new Promise<void>(resolve => { resolveDelete = resolve; }));
    const { result, rerender } = renderDashboardItems();
    await waitFor(() => expect(result.current.query.data).toEqual([item]));
    let deletion!: Promise<void>;
    act(() => { deletion = result.current.remove(item); });

    rerender({ activeSession: nextSession });
    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    const readsAfterTransition = load.mock.calls.length;

    resolveDelete();
    await act(async () => deletion);

    expect(load).toHaveBeenCalledTimes(readsAfterTransition);
  });
});

function renderDashboardItems(target = session, client = createTestQueryClient()) {
  return {
    client,
    ...renderHook(
      ({ activeSession }) => useSessionDashboardItems<ExampleItem, { label: string }>({
        queryKey: ['sessions'],
        resourceKey: 'notes',
        session: activeSession,
        load,
        saveItem,
        deleteItem,
      }),
      { initialProps: { activeSession: target }, wrapper: createQueryClientWrapper(client) },
    ),
  };
}
