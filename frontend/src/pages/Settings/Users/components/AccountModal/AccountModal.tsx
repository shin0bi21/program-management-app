import type { ReactElement } from 'react';
import { Controller } from 'react-hook-form';
import Checklist from '../../../../../common/components/Checklist/Checklist';
import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import FormFieldGroup from '../../../../../common/components/FormField/FormFieldGroup';
import Modal from '../../../../../common/components/Modal/Modal';
import { useProgramReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import useAccountModal, { type UseAccountModalOptions } from './hooks/useAccountModal';
import './AccountModal.css';

interface AccountModalProps extends UseAccountModalOptions {
  onClose: () => void;
}

/**
 * Owns staff-account fields and selector choices until close or save completion.
 * Callers mount this modal only while open (e.g. `{target && <AccountModal key={targetKey} ... />}`).
 * @param props - Optional saved non-youth account and save/close actions.
 * @example <AccountModal account={account} onClose={close} onSave={save} />
 */
export default function AccountModal({ account, onClose, onSave }: AccountModalProps): ReactElement {
  const { data: programs = [], isLoading: programsLoading } = useProgramReferences();
  const workflow = useAccountModal({ account, onSave });
  const isEdit = account !== undefined;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? 'Edit Account' : 'Invite Staff Account'}
      formId="account-form"
      status={workflow.submitStatus}
      statusMessages={workflow.statusMessages}
      action={isEdit ? 'update' : undefined}
    >
      <form id="account-form" onSubmit={workflow.submit}>
        <div className="form-row">
          <FormField id="firstName" label="First Name *" error={workflow.errors.firstName?.message}>
            <input id="firstName" type="text" disabled={workflow.isFormLocked} {...workflow.register('firstName')} />
          </FormField>
          <FormField id="lastName" label="Last Name *" error={workflow.errors.lastName?.message}>
            <input id="lastName" type="text" disabled={workflow.isFormLocked} {...workflow.register('lastName')} />
          </FormField>
        </div>
        <div className="form-row">
          <FormField id="email" label="Email *" error={workflow.errors.email?.message}>
            <input id="email" type="email" disabled={workflow.isFormLocked} {...workflow.register('email')} />
          </FormField>
          <Controller
            name="role"
            control={workflow.control}
            render={({ field }) => (
              <FormField id="role" label="Role" error={workflow.errors.role?.message}>
                <FloatingSelect
                  id="role"
                  ariaLabel="Role"
                  value={field.value ?? ''}
                  options={[
                    { id: 'staff', label: 'Staff' },
                    { id: 'project_manager', label: 'Project Manager' },
                    { id: 'admin', label: 'Admin' },
                  ]}
                  onChange={field.onChange}
                  disabled={workflow.isFormLocked}
                />
              </FormField>
            )}
          />
        </div>
        <FormFieldGroup label="Programs">
          {programsLoading && (
            <span className="account-programs__empty">Loading programs…</span>
          )}
          {!programsLoading && programs.length === 0 && (
            <span className="account-programs__empty">No assignable programs.</span>
          )}
          {!programsLoading && programs.length > 0 && (
            <Controller
              name="programIds"
              control={workflow.control}
              render={({ field }) => (
                <Checklist
                  variant="form"
                  ariaLabel="Programs"
                  options={programs.map(({ id, title }) => ({ id, label: title }))}
                  value={field.value}
                  onToggle={value => field.onChange(field.value.includes(value)
                    ? field.value.filter(id => id !== value)
                    : [...field.value, value])}
                  disabled={workflow.isFormLocked}
                />
              )}
            />
          )}
        </FormFieldGroup>
      </form>
    </Modal>
  );
}
