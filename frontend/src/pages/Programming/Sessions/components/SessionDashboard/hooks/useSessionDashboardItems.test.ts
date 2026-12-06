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

    act(() => result.current.openAdd());
    await act(async () => result.current.save({ label: 'Added' }));
    expect(saveItem).toHaveBeenLastCalledWith(session.id, { label: 'Added' }, null);

    act(() => result.current.openEdit(item));
    await act(async () => result.current.save({ label: 'Updated' }));
    expect(saveItem).toHaveBeenLastCalledWith(session.id, { label: 'Updated' }, item);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('clears editor, viewer, and confirmation targets when the session changes', async () => {
    const { result, rerender } = renderDashboardItems();
    await waitFor(() => expect(result.current.query.data).toEqual([item]));

    act(() => {
      result.current.openEdit(item);
      result.current.setDetailItem(item);
      result.current.requestDelete(item);
    });
    expect(result.current.editorTarget).toEqual(session);
    expect(result.current.editItem).toEqual(item);
    expect(result.current.detailItem).toEqual(item);
    expect(result.current.confirmAction).not.toBeNull();

    rerender({ activeSession: nextSession });
    await waitFor(() => expect(result.current).toMatchObject({
      editorTarget: null, editItem: null, detailItem: null, confirmAction: null,
    }));
  });

  it('resolves open targets from refreshed items and hides a missing edit target', async () => {
    const { result, rerender, client } = renderDashboardItems();
    await waitFor(() => expect(result.current.query.data).toEqual([item]));
    act(() => {
      result.current.openEdit(item);
      result.current.setDetailItem(item);
    });

    const refreshed = { ...item, label: 'Refreshed' };
    act(() => client.setQueryData(['sessions', session.id, 'notes'], [refreshed]));
    const refreshedSession = { ...session, title: 'Updated session title' };
    rerender({ activeSession: refreshedSession });

    await waitFor(() => expect(result.current.editItem).toEqual(refreshed));
    expect(result.current.detailItem).toEqual(refreshed);
    expect(result.current.editorTarget).toBe(refreshedSession);

    act(() => client.setQueryData(['sessions', session.id, 'notes'], []));

    await waitFor(() => expect(result.current.editorTarget).toBeNull());
    expect(result.current.editItem).toBeNull();
    expect(result.current.detailItem).toBeNull();
    act(() => result.current.openAdd());
    expect(result.current.editorTarget).toBe(refreshedSession);
    expect(result.current.editItem).toBeNull();
  });

  it('keeps a confirmed deletion out of the cache when refresh fails and preserves newer targets', async () => {
    const other: ExampleItem = { id: 'item-2', label: 'Other' };
    load.mockResolvedValue([item, other]);
    const { result, client } = renderDashboardItems();
    await waitFor(() => expect(result.current.query.data).toEqual([item, other]));
    act(() => {
      result.current.openEdit(item);
      result.current.setDetailItem(item);
      result.current.requestDelete(item);
    });
    let failRefresh!: (error: Error) => void;
    load.mockReturnValue(new Promise((_, reject) => { failRefresh = reject; }));
    let deletion!: Promise<void>;

    act(() => { deletion = result.current.confirmAction!.onConfirm(); });

    await waitFor(() => expect(result.current.query.data).toEqual([other]));
    expect(result.current.editorTarget).toBeNull();
    expect(result.current.editItem).toBeNull();
    expect(result.current.detailItem).toBeNull();
    act(() => {
      result.current.openEdit(other);
      result.current.setDetailItem(other);
    });

    await act(async () => {
      failRefresh(new Error('Refresh failed'));
      await deletion;
    });

    expect(deleteItem).toHaveBeenCalledWith(session.id, item.id);
    expect(client.getQueryData(['sessions', session.id, 'notes'])).toEqual([other]);
    await waitFor(() => expect(result.current.query.isError).toBe(true));
    expect(result.current.editorTarget).toEqual(session);
    expect(result.current.editItem).toEqual(other);
    expect(result.current.detailItem).toEqual(other);
  });

  it('ignores a delete completion after the selected session changes', async () => {
    let resolveDelete!: () => void;
    deleteItem.mockReturnValue(new Promise<void>(resolve => { resolveDelete = resolve; }));
    const { result, rerender } = renderDashboardItems();
    await waitFor(() => expect(result.current.query.data).toEqual([item]));
    act(() => {
      result.current.openEdit(item);
      result.current.requestDelete(item);
    });
    let deletion!: Promise<void>;
    act(() => { deletion = result.current.confirmAction!.onConfirm(); });

    rerender({ activeSession: nextSession });
    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    const readsAfterTransition = load.mock.calls.length;
    expect(result.current.editorTarget).toBeNull();

    resolveDelete();
    await act(async () => deletion);

    expect(load).toHaveBeenCalledTimes(readsAfterTransition);
    expect(result.current.confirmAction).toBeNull();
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
        loadErrorMessage: 'Could not load items.',
        saveItem,
        deleteItem,
        deleteConfirmation: () => ({
          title: 'Delete Item',
          message: 'Delete this item?',
          successMessage: 'Item deleted.',
        }),
      }),
      { initialProps: { activeSession: target }, wrapper: createQueryClientWrapper(client) },
    ),
  };
}
