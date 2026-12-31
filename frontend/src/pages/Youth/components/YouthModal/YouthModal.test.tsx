import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeYouthProfile } from '../../../../tests/factories/youth';
import { renderOpenModal } from '../../../../tests/queryClientTestUtils';
import { getSchoolReferences } from '../../../../common/features/referenceData/api/referenceData.api';
import { setSchool } from '../../../../common/features/SchoolModal/api/schoolModal.api';
import { setYouth, setYouthContacts } from '../../api/youth.api';
import type { UseYouthModalOptions } from './hooks/useYouthModal';
import YouthModal, { type YouthModalProps } from './YouthModal';

const newSchoolId = '00000000-0000-4000-8000-000000000001';

const authState = vi.hoisted(() => ({
  permissions: ['write:schools'] as string[],
}));

vi.mock('../../api/youth.api', () => ({ setYouth: vi.fn(), setYouthContacts: vi.fn() }));
vi.mock('../../../../common/features/SchoolModal/api/schoolModal.api', () => ({ setSchool: vi.fn() }));

vi.mock('../../../../common/features/referenceData/api/referenceData.api', () => ({ getSchoolReferences: vi.fn() }));

vi.mock('../../../../auth/session', () => ({
  useAuth: () => authState,
}));

const onSaved = vi.fn<YouthModalProps['onSaved']>();

describe('YouthModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(setYouth).mockResolvedValue(makeYouthProfile());
    vi.mocked(getSchoolReferences).mockResolvedValue([]);
    authState.permissions = ['write:schools'];
  });

  it('saves a new profile and hands it back', async () => {
    renderModal();
    fillRequiredFields();
    submitForm();

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(makeYouthProfile()));
    expect(setYouth).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ firstName: 'Jamie', lastName: 'Test', dateOfBirth: '2012-08-19' }),
      undefined,
    );
  });

  it('saves an edited profile and hands it back', async () => {
    const saved = makeYouthProfile({ firstName: 'Updated' });
    vi.mocked(setYouth).mockResolvedValue(saved);
    renderModal({ youthData: makeYouthProfile() });
    fillRequiredFields('Updated');
    submitForm();

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved));
    expect(setYouth).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ firstName: 'Updated' }), 'youth-1');
  });

  it('saves only the contacts in contact mode', async () => {
    const saved = makeYouthProfile({ contacts: [{ id: 'contact-1', phoneNumber: '416-555-0199', type: 'parent' }] });
    vi.mocked(setYouthContacts).mockResolvedValue(saved);
    renderModal({ youthData: makeYouthProfile(), mode: 'contact' });
    fireEvent.change(screen.getByLabelText('Phone Number *'), { target: { value: '416-555-0199' } });
    submitForm();

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved));
    expect(setYouthContacts).toHaveBeenCalledExactlyOnceWith('youth-1', [
      expect.objectContaining({ phoneNumber: '416-555-0199', type: 'parent' }),
    ]);
    expect(setYouth).not.toHaveBeenCalled();
  });

  it('keeps the form open and reports nothing when the save fails', async () => {
    vi.mocked(setYouth).mockRejectedValue(new Error('offline'));
    renderModal();
    fillRequiredFields();
    submitForm();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('includes login email when inviting during youth creation', async () => {
    renderModal({ inviteYouth: true });
    fillRequiredFields();
    fireEvent.change(screen.getByLabelText('Login Email'), { target: { value: 'new-youth@example.com' } });
    submitForm();
    await waitFor(() => {
      expect(setYouth).toHaveBeenCalledWith(expect.objectContaining({ email: 'new-youth@example.com' }), undefined);
    });
  });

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

    await waitFor(() => expect(setYouth).toHaveBeenCalledWith(expect.objectContaining({ schoolId: newSchoolId }), undefined));
  });
});

/**
 * Renders one open Youth form with the supplied scenario props.
 * @param props - Initial profile, mode, or invitation for this test.
 * @example renderModal({ youthData: profile }) // edits the supplied profile
 */
function renderModal(props: UseYouthModalOptions = {}) {
  return renderOpenModal(YouthModal, { ...props, onSaved });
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
