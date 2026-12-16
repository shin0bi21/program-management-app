import type { UseFormRegisterReturn } from 'react-hook-form';
import type { FormEvent, ReactNode } from 'react';
import FloatingSelect from '../../../components/FloatingSelect/FloatingSelect';
import FormField from '../../../components/FormField/FormField';
import Modal from '../../../components/Modal/Modal';
import type { ModalAction, SubmitStatus, SubmitStatusMessages } from '../../../components/Modal/submitStatus';

interface NoteModalProps {
  title: string;
  formId: string;
  categoryLabel: string;
  category: string;
  categoryOptions: Array<{ id: string; name: string }>;
  detailsField: UseFormRegisterReturn<'details'>;
  submitStatus: SubmitStatus;
  statusMessages?: SubmitStatusMessages;
  action?: ModalAction;
  maxLength?: number;
  children?: ReactNode;
  onCategoryChange?: (category: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onClose: () => void;
}

/**
 * Displays a caller-owned note draft with shared submission feedback.
 * The caller's mounted form owns initialization and the draft's lifetime; callers mount it only while open.
 * @param props - Controlled fields, submission state, and form callbacks; omit onCategoryChange for a fixed category.
 * @example <NoteModal {...noteFields} onClose={close} />
 */
export default function NoteModal({
  title,
  formId,
  categoryLabel,
  category,
  categoryOptions,
  detailsField,
  submitStatus,
  statusMessages,
  action,
  maxLength = 5000,
  children,
  onCategoryChange,
  onSubmit,
  onClose,
}: NoteModalProps) {
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={title}
      formId={formId}
      status={submitStatus}
      statusMessages={statusMessages}
      action={action}
    >
      <form id={formId} onSubmit={onSubmit}>
        <FormField id={`${formId}-category`} label={categoryLabel}>
          <FloatingSelect
            id={`${formId}-category`}
            ariaLabel={categoryLabel}
            value={category}
            options={categoryOptions.map(({ id, name }) => ({ id, label: name }))}
            onChange={onCategoryChange}
          />
        </FormField>
        <FormField id={`${formId}-details`} label="Note *">
          <textarea
            id={`${formId}-details`}
            rows={5}
            maxLength={maxLength}
            required
            {...detailsField}
          />
        </FormField>
        {children}
      </form>
    </Modal>
  );
}
