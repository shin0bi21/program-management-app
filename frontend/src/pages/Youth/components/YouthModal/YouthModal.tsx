import { Controller } from 'react-hook-form';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPen, faTrash } from '@fortawesome/free-solid-svg-icons';
import FormField from '../../../../common/components/FormField/FormField';
import FloatingSelect from '../../../../common/components/FloatingSelect/FloatingSelect';
import Modal, { type ModalContentProps } from '../../../../common/components/Modal/Modal';
import useSchoolModal from '../../../../common/features/SchoolModal/hooks/useSchoolModal';
import type { SetYouthInput, SetYouthContactsInput } from '../../../../../../backend/src/features/youth/contracts/youth.schemas';
import { useAuth } from '../../../../auth/authContext';
import type { SchoolAction } from '../../../../common/features/SchoolModal/types';
import useYouthModal, { type UseYouthModalOptions } from './hooks/useYouthModal';
import { getDate } from '../../../../common/utils/date';
import './YouthModal.css';

type YouthInput = SetYouthInput | SetYouthContactsInput;

/** Supplies the profile, primary-contact, or invitation form for the requested action. */
export default function YouthModal(data: UseYouthModalOptions) {
  const contactOnly = data.mode === 'contact';
  let title = 'Add Youth Profile';
  if (data.mode !== 'contact' && data.inviteYouth) title = 'Invite Youth';
  if (data.youthData) title = 'Update Youth Profile';
  if (contactOnly) title = 'Primary Contact';

  return <Modal
    data={data}
    title={title}
    content={YouthForm}
    onSave={async (input: YouthInput) => {
      if (data.mode === 'contact') return data.onSave(input.contacts ?? []);
      if ('firstName' in input) return data.onSave(input);
    }}
    successMessage={() => data.youthData || contactOnly ? 'Updated successfully.' : 'Added successfully.'}
  />;
}

/** Validates the mounted draft and opens school management from the school selector. */
function YouthForm(props: ModalContentProps<UseYouthModalOptions, YouthInput>) {
  const { data, formId, formRef, onSave } = props;
  const contactOnly = data.mode === 'contact';
  const inviteYouth = data.mode !== 'contact' && data.inviteYouth === true;
  const { permissions } = useAuth();
  const canManageSchools = permissions.includes('write:schools');
  const manageSchool = useSchoolModal();
  const form = useYouthModal(props.data);

  const openSchool = (action: SchoolAction) => {
    manageSchool(action, { schoolId: form.draft.schoolId ?? '', onChange: form.selectSchoolId });
  };

  return <form id={formId} ref={formRef} onSubmit={form.handleSubmit(onSave)}>
    {!contactOnly && (
      <>
        {/* General Information */}
        <div className="section-header">
          <h3>General Information</h3>
        </div>
        <div className="form-row">
          <FormField id="firstName" label="First Name *" error={form.errors.firstName?.message}>
            <input id="firstName" type="text" {...form.register('firstName')} />
          </FormField>
          <FormField id="lastName" label="Last Name *" error={form.errors.lastName?.message}>
            <input id="lastName" type="text" {...form.register('lastName')} />
          </FormField>
        </div>

        <div className="form-row">
          <FormField id="dateOfBirth" label="Date of Birth (optional)" error={form.errors.dateOfBirth?.message}>
            <input id="dateOfBirth" type="date" max={getDate(-1)} {...form.register('dateOfBirth')} />
          </FormField>
        </div>

        {inviteYouth && (
          <FormField id="email" label="Login Email" error={form.errors.email?.message}>
            <input
              id="email"
              type="email"
              placeholder="youth@example.com"
              disabled={!!data.youthData?.account}
              {...form.register('email')}
            />
          </FormField>
        )}

        <FormField id="school" label="School" error={form.schoolsError}>
          <FloatingSelect
            id="school"
            value={form.draft.schoolId ?? ''}
            options={form.schools.map(({ id, name }) => ({ id, label: name }))}
            onChange={form.selectSchoolId}
            placeholder="Select a school"
            loading={form.schoolsLoading}
            action={canManageSchools ? { label: '+ Add school', onSelect: () => openSchool({ type: 'add' }) } : undefined}
            optionActions={canManageSchools ? option => {
              const school = form.schools.find(item => item.id === option.id)!;
              return [
                { label: 'Edit', icon: <FontAwesomeIcon icon={faPen} />, onSelect: () => openSchool({ type: 'edit', school }) },
                { label: 'Delete', icon: <FontAwesomeIcon icon={faTrash} />, variant: 'danger', onSelect: () => openSchool({ type: 'delete', school }) },
              ];
            } : undefined}
          />
        </FormField>

        {form.draft.addresses?.map((_, index) => (
          <FormField
            key={index}
            id={`address-${index}`}
            label="Address (optional)"
            error={form.errors.addresses?.[index]?.address?.message}
          >
            <input
              id={`address-${index}`}
              type="text"
              placeholder="123 Main Street"
              {...form.register(`addresses.${index}.address`)}
            />
          </FormField>
        ))}
      </>
    )}

    {/* Contacts Section */}
    <div className={contactOnly ? undefined : 'section-divider'}>
      <div className="section-header">
        <h3>Primary Contact <span className="section-optional">(optional)</span></h3>
      </div>

      <div className="section-content">
        {form.contacts.map((contact, index) => (
          <div key={contact.id} className="form-row">
            <FormField id={`phoneNumber-${index}`} label="Phone Number *" error={form.errors.contacts?.[index]?.phoneNumber?.message}>
              <input
                id={`phoneNumber-${index}`}
                type="tel"
                {...form.register(`contacts.${index}.phoneNumber`)}
                placeholder="(416) 555-1234"
              />
            </FormField>
            <FormField id={`type-${index}`} label="Relationship *">
              <Controller
                control={form.control}
                name={`contacts.${index}.type`}
                render={({ field }) => (
                  <FloatingSelect
                    id={`type-${index}`}
                    ariaLabel={`Relationship ${index + 1}`}
                    value={field.value ?? 'parent'}
                    options={[
                      { id: 'parent', label: 'Parent' },
                      { id: 'guardian', label: 'Guardian' },
                      { id: 'sibling', label: 'Sibling' },
                    ]}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
          </div>
        ))}
      </div>
    </div>
  </form>;
}
