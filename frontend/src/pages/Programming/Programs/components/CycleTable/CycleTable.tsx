import tableRefreshMessage from '../../../../../common/components/Table/tableRefreshMessage';
import Modal from '../../../../../common/components/Modal/Modal';
import Button from '../../../../../common/components/Button/Button';
import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter, { type PageMessageChangeHandler } from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { CycleReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import useCycleTableData from './hooks/useCycleTableData';
import useCycleTable from './hooks/useCycleTable';

interface CycleTableProps {
  onEdit: (cycle: CycleReference) => void;
  onDelete: (cycle: CycleReference) => void;
  isOpen: boolean;
  enabled: boolean;
  onClose: () => void;
  onAdd: () => void;
  onMessageChange: PageMessageChangeHandler;
}

/**
 * Keeps cycle membership loaded through child dialogs and displays complete cycle rows.
 * @param props - Management-session state, and permitted edit/delete actions.
 * @example <CycleTable {...managementProps} />
 */
export default function CycleTable({ enabled, ...props }: CycleTableProps) {
  return enabled ? <CycleManagement {...props} /> : null;
}

/**
 * Keeps the cycle query mounted while an edit or confirmation suspends its dialog.
 * @param props - Management visibility and actions for the active session.
 * @example <CycleManagement {...managementProps} />
 */
function CycleManagement({ onEdit, onDelete, isOpen, onClose, onAdd, onMessageChange }: Omit<CycleTableProps, 'enabled'>) {
  const query = useCycleTableData();
  const { columns } = useCycleTable({ onEdit, onDelete });
  usePageMessageReporter(onMessageChange, query.error || query.nextPageError, {
    label: 'Retry', onClick: query.nextPageError ? query.retryNextPage : query.retry,
  }, tableRefreshMessage(query.refreshNotice));

  return <Modal isOpen={isOpen} title="Manage Cycles" maxWidth="900px" onClose={onClose}>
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
