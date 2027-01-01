import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeLead } from '../../../../../tests/factories/lead';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import { setLead } from '../../api/leads.api';
import LeadModal, { type LeadModalProps } from './LeadModal';

vi.mock('../../api/leads.api', () => ({ setLead: vi.fn() }));

const lead = makeLead();

describe('LeadModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('saves the edited intake and hands back the saved lead', async () => {
    const saved = { ...lead, contactPhoneNumber: '416-555-0188' };
    vi.mocked(setLead).mockResolvedValue(saved);
    const onSaved = openLeadModal();

    fireEvent.change(screen.getByLabelText('Phone Number *'), { target: { value: saved.contactPhoneNumber } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved));
    expect(setLead).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ contactPhoneNumber: saved.contactPhoneNumber }),
      lead.id,
    );
  });
});

/** Opens the editor for the saved lead, and returns its saved callback. */
function openLeadModal() {
  const onSaved = vi.fn<LeadModalProps['onSaved']>();
  renderOpenModal(LeadModal, { lead, onSaved });
  return onSaved;
}
