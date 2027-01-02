import Checklist from '../../../../../common/components/Checklist/Checklist';
import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import type { Account, SetAccountInput } from '../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import { setAccount } from '../../api/accounts.api';
import useAccountModal, { type UseAccountModalOptions } from './hooks/useAccountModal';

export interface AccountModalProps extends UseAccountModalOptions {
  onSaved: (account: Account) => void;
}

/**
 * Invites a staff member or edits their account, and saves it.
 * @param data - Account to edit, if any, and a callback that receives the saved account.
 * @example openModal(AccountModal, { account, onSaved })
 */
export default function AccountModal(data: AccountModalProps) {
  return <Modal
    data={data}
    title={data.account ? 'Edit Account' : 'Invite Staff Account'}
    content={AccountForm}
    onSave={async (input: SetAccountInput, data) => data.onSaved(await setAccount(input, data.account?.id))}
    successMessage={() => data.account ? 'Updated successfully.' : 'Invitation sent!'}
  />;
}

/** Validates the mounted account draft with its program selections. */
function AccountForm(props: ModalContentProps<AccountModalProps, SetAccountInput>) {
  const form = useAccountModal(props.data);
  const { account } = props.data;

  return <form id={props.formId} ref={props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
    <div className="form-pair">
      <FormField id="firstName" label="First Name *" error={form.errors.firstName?.message}>
        <input id="firstName" type="text" {...form.register('firstName')} />
      </FormField>
      <FormField id="lastName" label="Last Name *" error={form.errors.lastName?.message}>
        <input id="lastName" type="text" {...form.register('lastName')} />
      </FormField>
    </div>
    <div className="form-pair">
      <FormField id="email" label="Email *" error={form.errors.email?.message}>
        <input id="email" type="email" {...form.register('email')} />
      </FormField>
      <FormField id="role" label="Role" error={form.errors.role?.message}>
        <FloatingSelect
          id="role"
          ariaLabel="Role"
          value={form.draft.role ?? ''}
          options={form.roleOptions}
          savedOption={account && { id: account.role, label: account.roleLabel }}
          onChange={form.selectRole}
        />
      </FormField>
    </div>
    <fieldset className="form-field-group">
      <legend>Programs</legend>
      <Checklist
        variant="form"
        ariaLabel="Programs"
        options={form.programs.map(({ id, title }) => ({ id, label: title }))}
        savedOptions={undefined}
        selectedIds={form.draft.programIds ?? []}
        onChange={form.selectProgramIds}
        loading={form.programsLoading}
        error={form.programsError}
        emptyMessage="No assignable programs."
      />
    </fieldset>
  </form>;
}
