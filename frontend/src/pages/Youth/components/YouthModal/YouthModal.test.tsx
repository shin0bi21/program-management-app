import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeYouthProfile } from '../../../../tests/factories/youth';
import { renderOpenModal } from '../../../../tests/queryClientTestUtils';
import { getSchoolReferences } from '../../../../common/features/referenceData/api/referenceData.api';
import { setSchool } from '../../../../common/features/SchoolModal/api/schoolModal.api';
import YouthModal from './YouthModal';

const newSchoolId = '00000000-0000-4000-8000-000000000001';
const firstAddressId = '00000000-0000-4000-8000-000000000002';
const secondAddressId = '00000000-0000-4000-8000-000000000003';

const authState = vi.hoisted(() => ({
  permissions: ['write:schools'] as string[],
}));

vi.mock('../../../../common/features/SchoolModal/api/schoolModal.api', () => ({ setSchool: vi.fn() }));

vi.mock('../../../../common/features/referenceData/api/referenceData.api', () => ({ getSchoolReferences: vi.fn() }));

vi.mock('../../../../auth/session', () => ({
  useAuth: () => authState,
}));

const onSave = vi.fn();

describe('YouthModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onSave.mockResolvedValue(undefined);
    vi.mocked(getSchoolReferences).mockResolvedValue([]);
    authState.permissions = ['write:schools'];
  });

  describe('rendering', () => {
    it('shows only the primary contact section in contact mode', () => {
      renderModal({ youthData: makeYouthProfile(), mode: 'contact' });

      expect(screen.getByRole('group', { name: 'Primary Contact (optional)' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'General Information' })).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/Address/)).not.toBeInTheDocument();
      expect(screen.queryByLabelText('School')).not.toBeInTheDocument();
      expect(screen.getByLabelText(/Phone Number/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Relationship/)).toBeInTheDocument();
    });

    it('pre-fills first and last name when editing', () => {
      renderModal({ youthData: makeYouthProfile({ firstName: 'Jordan', lastName: 'Smith', dateOfBirth: '2012-08-19' }) });
      expect(screen.getByDisplayValue('Jordan')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Smith')).toBeInTheDocument();
    });

    it('shows an existing account email as read-only in account mode', () => {
      renderModal({ inviteYouth: true, youthData: makeYouthProfile({ account: { email: 'youth@example.com', status: 'active' } }) });
      expect(screen.getByLabelText('Login Email')).toHaveValue('youth@example.com');
      expect(screen.getByLabelText('Login Email')).toBeDisabled();
    });

    it('offers school creation only with school write permission', async () => {
      const { unmount } = renderModal();
      await openSchoolChoices();
      expect(screen.getByRole('button', { name: '+ Add school' })).toBeInTheDocument();
      unmount();

      authState.permissions = [];
      renderModal();
      await openSchoolChoices();
      expect(screen.queryByRole('button', { name: '+ Add school' })).not.toBeInTheDocument();
    });

    it('shows edit and delete actions on each school option for writers', async () => {
      vi.mocked(getSchoolReferences).mockResolvedValue([{ id: 'school-1', name: 'Central High' }]);
      renderModal();
      await openSchoolChoices();

      expect(screen.getByRole('button', { name: 'Edit Central High' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Delete Central High' })).toBeInTheDocument();
    });

    it('includes the newly saved school in the youth submission', async () => {
      vi.mocked(setSchool).mockResolvedValue({ id: newSchoolId, name: 'New School' });
      renderModal();
      fillRequiredFields();

      await openSchoolChoices();
      fireEvent.click(screen.getByRole('button', { name: '+ Add school' }));
      fireEvent.change(screen.getByLabelText('School Name *'), { target: { value: 'New School' } });
      submitForm();

      await screen.findByRole('heading', { name: 'Add Youth Profile' }, { timeout: 2000 });
      submitForm();

      await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ schoolId: newSchoolId })));
    });
  });

  describe('interactions', () => {
    it('marks the birth date optional', () => {
      renderModal();
      expect(screen.getByLabelText('Date of Birth (optional)')).not.toBeRequired();
    });
  });

  describe('submissions', () => {
    it('preserves every address ID when editing', async () => {
      renderModal({ youthData: makeYouthProfile({
        addresses: [
          { id: firstAddressId, address: '123 Main Street' },
          { id: secondAddressId, address: '456 Queen Street' },
        ],
      }) });
      fireEvent.change(screen.getAllByLabelText('Address (optional)')[0], { target: { value: '789 King Street' } });
      submitForm();

      await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
        addresses: [
          { id: firstAddressId, address: '789 King Street' },
          { id: secondAddressId, address: '456 Queen Street' },
        ],
      })));
    });

    it('includes login email when inviting during youth creation', async () => {
      renderModal({ inviteYouth: true });
      fillRequiredFields();
      fireEvent.change(screen.getByLabelText('Login Email'), { target: { value: 'new-youth@example.com' } });
      submitForm();
      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ email: 'new-youth@example.com' }));
      });
    });
  });
});

/**
 * Renders one open Youth form with default callbacks and the supplied scenario props.
 * @param props - Initial profile, mode, school workflow, or callbacks for this test.
 * @example renderModal({ youthData: profile }) // edits the supplied profile
 */
function renderModal(props: Partial<ComponentProps<typeof YouthModal>> = {}) {
  const modalProps = {
    onSave,
    ...props,
  } as ComponentProps<typeof YouthModal>;
  return renderOpenModal(YouthModal, modalProps);
}

/**
 * Enters profile names and a valid birth date before the test submits the form.
 * @param firstName - First name to enter.
 * @param lastName - Last name to enter.
 * @example fillRequiredFields('Jordan', 'Smith')
 */
function fillRequiredFields(firstName = 'Jamie', lastName = 'Test') {
  fireEvent.change(document.getElementById('firstName')!, { target: { value: firstName } });
  fireEvent.change(document.getElementById('lastName')!, { target: { value: lastName } });
  fireEvent.change(screen.getByLabelText('Date of Birth (optional)'), { target: { value: '2012-08-19' } });
}

/**
 * Opens the School choices once they have loaded.
 * @example await openSchoolChoices() // shows the loaded schools and permitted actions
 */
async function openSchoolChoices() {
  const schoolPicker = screen.getByRole('combobox', { name: 'School' });
  await waitFor(() => expect(schoolPicker).toBeEnabled());
  fireEvent.click(schoolPicker);
}

/**
 * Submits the currently rendered Youth form through its validation boundary.
 * @example submitForm() // displays validation errors or starts the profile save
 */
function submitForm() {
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
}
