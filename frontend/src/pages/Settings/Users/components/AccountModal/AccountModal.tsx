import Checklist from '../../../../../common/components/Checklist/Checklist';
import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import FormFieldGroup from '../../../../../common/components/FormField/FormFieldGroup';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import { staffRoleSchema, type SetAccountInput } from '../../../../../../../backend/src/features/settings/accounts/contracts/account.schemas';
import { USER_ROLE_LABELS } from '../../types';
import useAccountModal, { type UseAccountModalOptions } from './hooks/useAccountModal';

/** Supplies the staff-account fields and action for an invitation or edit. */
export default function AccountModal(data: UseAccountModalOptions) {
  return <Modal
    data={data}
    title={data.account ? 'Edit Account' : 'Invite Staff Account'}
    content={AccountForm}
    onSave={input => data.onSave(input)}
    successMessage={() => data.account ? 'Updated successfully.' : 'Invitation sent!'}
  />;
}

/** Validates the mounted account draft with its program selections. */
function AccountForm(props: ModalContentProps<UseAccountModalOptions, SetAccountInput>) {
  const form = useAccountModal(props.data);

  return <form id={props.formId} ref={props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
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
  </form>;
}
