import type { ReactNode } from 'react';
import Modal, { type ModalContentProps } from '../Modal/Modal';

interface ConfirmModalProps {
  title: string;
  message: ReactNode;
  confirmVariant?: 'primary' | 'danger';
  action?: 'delete';
  successMessage?: string;
  onConfirm: () => Promise<void>;
}

/** Presents the requested confirmation and its outcome. */
export default function ConfirmModal(data: ConfirmModalProps) {
  return <Modal
    data={data}
    title={(action: ConfirmModalProps) => action.title}
    saveLabel="Confirm"
    saveVariant={action => action.confirmVariant ?? (action.action === 'delete' ? 'danger' : 'primary')}
    successMessage={action => action.successMessage ?? (action.action === 'delete' ? 'Deleted successfully.' : undefined)}
    onSave={(_, action) => action.onConfirm()}
    content={Confirmation}
  />;
}

/** Renders the action to confirm and submits it through the shared modal. */
function Confirmation({ data, formId, formRef, onSave }: ModalContentProps<ConfirmModalProps, undefined>) {
  return <form id={formId} ref={formRef} onSubmit={event => {
    event.preventDefault();
    onSave(undefined);
  }}>
    <p>{data.message}</p>
  </form>;
}
