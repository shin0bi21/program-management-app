import Modal, { type ModalContentProps } from '../Modal/Modal';
import type { ConfirmAction } from './types';

/** Presents the requested confirmation and its outcome. */
export default function ConfirmModal(data: ConfirmAction) {
  return <Modal
    data={data}
    title={(action: ConfirmAction) => action.title}
    saveLabel="Confirm"
    saveVariant={action => action.confirmVariant ?? (action.action === 'delete' ? 'danger' : 'primary')}
    successMessage={action => action.successMessage ?? (action.action === 'delete' ? 'Deleted successfully.' : undefined)}
    onSave={(_, action) => action.onConfirm()}
    content={Confirmation}
  />;
}

/** Renders the action to confirm and submits it through the shared modal. */
function Confirmation({ data, formId, formRef, onSave }: ModalContentProps<ConfirmAction, undefined>) {
  return <form id={formId} ref={formRef} onSubmit={event => {
    event.preventDefault();
    onSave(undefined);
  }}>
    <p>{data.message}</p>
  </form>;
}
