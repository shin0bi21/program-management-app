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

  it('saves created and edited items, then reloads the list', async () => {
    const added: ExampleItem = { id: 'item-2', label: 'Added' };
    const { result } = renderDashboardItems();
    await waitFor(() => expect(result.current.query.data).toEqual([item]));

    load.mockResolvedValue([added, item]);
    await act(async () => result.current.save({ label: 'Added' }));
    await waitFor(() => expect(result.current.query.data).toEqual([added, item]));
    expect(saveItem).toHaveBeenLastCalledWith(session.id, { label: 'Added' }, null);

    await act(async () => result.current.save({ label: 'Updated' }, item));
    expect(saveItem).toHaveBeenLastCalledWith(session.id, { label: 'Updated' }, item);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('deletes an item, then reloads the list', async () => {
    const { result } = renderDashboardItems();
    await waitFor(() => expect(result.current.query.data).toEqual([item]));

    load.mockResolvedValue([]);
    await act(async () => result.current.remove(item));

    await waitFor(() => expect(result.current.query.data).toEqual([]));
    expect(deleteItem).toHaveBeenCalledWith(session.id, item.id);
  });
});

function renderDashboardItems() {
  return renderHook(() => useSessionDashboardItems<ExampleItem, { label: string }>({
    queryKey: ['sessions'],
    resourceKey: 'notes',
    session,
    load,
    saveItem,
    deleteItem,
  }), { wrapper: createQueryClientWrapper(createTestQueryClient()) });
}
