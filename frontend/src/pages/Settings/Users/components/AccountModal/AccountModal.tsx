import Checklist from '../../../../../common/components/Checklist/Checklist';
import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import FormFieldGroup from '../../../../../common/components/FormField/FormFieldGroup';
import Modal from '../../../../../common/components/Modal/Modal';
import { staffRoleSchema } from '../../../../../../../backend/src/features/settings/accounts/contracts/account.schemas';
import { USER_ROLE_LABELS } from '../../types';
import useAccountModal, { type UseAccountModalOptions } from './hooks/useAccountModal';

interface AccountModalProps extends UseAccountModalOptions {
  onClose: () => void;
}

/**
 * Owns staff-account fields and selector choices until close or save completion.
 * Callers mount this modal only while open (e.g. `{target && <AccountModal key={targetKey} ... />}`).
 * @param props - Optional saved non-youth account and save/close actions.
 * @example <AccountModal account={account} onClose={close} onSave={save} />
 */
export default function AccountModal(props: AccountModalProps) {
  const form = useAccountModal(props);

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title={props.account ? 'Edit Account' : 'Invite Staff Account'}
      formId="account-form"
      save={form.save}
      statusMessages={form.statusMessages}
      action={form.action}
    >
      <form id="account-form" onSubmit={form.submit}>
        <div className="form-row">
          <FormField id="firstName" label="First Name *" error={form.errors.firstName?.message}>
            <input id="firstName" type="text" {...form.register('firstName')} />
          </FormField>
          <FormField id="lastName" label="Last Name *" error={form.errors.lastName?.message}>
            <input id="lastName" type="text" {...form.register('lastName')} />
          </FormField>
        </div>
        <div className="form-row">
          <FormField id="email" label="Email *" error={form.errors.email?.message}>
            <input id="email" type="email" {...form.register('email')} />
          </FormField>
          <FormField id="role" label="Role" error={form.errors.role?.message}>
            <FloatingSelect
              id="role"
              ariaLabel="Role"
              value={form.draft.role ?? ''}
              options={staffRoleSchema.options.map(role => ({ id: role, label: USER_ROLE_LABELS[role] }))}
              onChange={form.selectRole}
            />
          </FormField>
        </div>
        <FormFieldGroup label="Programs">
          <Checklist
            variant="form"
            ariaLabel="Programs"
            options={form.programs.map(({ id, title }) => ({ id, label: title }))}
            value={form.draft.programIds ?? []}
            onChange={form.selectProgramIds}
            loading={form.programsLoading}
            error={form.programsError}
            emptyMessage="No assignable programs."
          />
        </FormFieldGroup>
      </form>
    </Modal>
  );
}
