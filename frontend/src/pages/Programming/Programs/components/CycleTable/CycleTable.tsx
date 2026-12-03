import type { ReactElement } from 'react';
import tableRefreshMessage from '../../../../../common/components/Table/tableRefreshMessage';
import Modal from '../../../../../common/components/Modal/Modal';
import Button from '../../../../../common/components/Button/Button';
import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { CycleReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import useCycleTableData from './hooks/useCycleTableData';
import useCycleTable from './hooks/useCycleTable';

interface CycleTableProps {
  onEdit: (cycle: CycleReference) => void;
  onDelete: (cycle: CycleReference) => void;
  suspended?: boolean;
  onClose: () => void;
  onAdd: () => void;
}

/**
 * Keeps the cycle table query mounted while a child editor or confirmation suspends the dialog.
 * Callers mount this dialog only while cycle management is open (e.g. `{cyclesOpen && <CycleTable ... />}`).
 * @param props - Suspension state and permitted cycle management actions.
 * @example <CycleTable suspended={hasChildDialog} onEdit={edit} onDelete={remove} onAdd={add} onClose={close} />
 */
export default function CycleTable({
  onEdit,
  onDelete,
  suspended = false,
  onClose,
  onAdd,
}: CycleTableProps): ReactElement {
  const query = useCycleTableData();
  const columns = useCycleTable({ onEdit, onDelete });

  usePageMessageReporter(
    undefined,
    query.error || query.nextPageError,
    { label: 'Retry', onClick: query.nextPageError ? query.retryNextPage : query.retry },
    tableRefreshMessage(query.refreshNotice),
  );

  return <Modal isOpen={!suspended} title="Manage Cycles" maxWidth="900px" onClose={onClose}>
    <Button onClick={onAdd}>+ Add Cycle</Button>
    <Table
      ariaLabel="Cycles"
      columns={columns}
      data={query.rows}
      loading={query.loading}
      refreshing={query.refreshing}
      unavailable={query.error && !query.rows.length ? { title: 'Cycles unavailable', onRetry: query.retry } : undefined}
      hasNextPage={query.hasNextPage}
      loadingNextPage={query.loadingNextPage}
      nextPageUnavailable={query.nextPageError ? { onRetry: query.retryNextPage } : undefined}
      onLoadNextPage={query.loadNextPage}
      keyExtractor={cycle => cycle.id}
      emptyMessage="No cycles yet"
    />
  </Modal>;
}
