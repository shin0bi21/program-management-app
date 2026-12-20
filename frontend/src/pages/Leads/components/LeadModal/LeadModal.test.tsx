import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderOpenModal } from '../../../../tests/queryClientTestUtils';
import LeadModal from './LeadModal';
import type { Lead } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';

describe('LeadModal', () => {
  it('submits a direct lead', async () => {
    const onSave = vi.fn<ComponentProps<typeof LeadModal>['onSave']>().mockResolvedValue(undefined);
    renderOpenModal(LeadModal, { onSave });

    fireEvent.change(document.getElementById('lead-youthFirstName')!, { target: { value: 'Avery' } });
    fireEvent.change(document.getElementById('lead-youthLastName')!, { target: { value: 'Outreach' } });
    fireEvent.change(document.getElementById('lead-dateOfBirth')!, { target: { value: `${new Date().getFullYear() - 14}-01-01` } });
    fireEvent.change(document.getElementById('lead-school')!, { target: { value: 'Test School' } });
    fireEvent.change(document.getElementById('lead-contactPhoneNumber')!, { target: { value: '416-555-0142' } });
    fireEvent.click(screen.getByRole('button', { name: 'Relationship' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Parent' }));
    fireEvent.click(screen.getByRole('button', { name: 'How Did You Hear About Us?' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Online' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      youthFirstName: 'Avery',
      youthLastName: 'Outreach',
      dateOfBirth: `${new Date().getFullYear() - 14}-01-01`,
      school: 'Test School',
      contactPhoneNumber: '416-555-0142',
      contactRelationship: 'parent',
      discoverySource: 'online',
      notes: null,
    }));
  });

  it('prefills and updates an existing Lead', async () => {
    const lead: Lead = {
      id: 'lead-1', origin: 'internal' as const, submittedByRole: 'staff' as const, convertedYouthId: null,
      youthFirstName: 'Avery', youthLastName: 'Outreach', dateOfBirth: `${new Date().getFullYear() - 14}-01-01`, age: 14, school: 'Test School',
      recommendedProgramId: null, recommendedProgram: null,
      contactPhoneNumber: '416-555-0142',
      contactRelationship: 'guardian' as const, discoverySource: 'online' as const, notes: null,
      status: 'new' as const, statusUpdatedAt: new Date().toISOString(), createdAt: new Date().toISOString(),
    };
    const onSave = vi.fn<ComponentProps<typeof LeadModal>['onSave']>().mockResolvedValue(undefined);

    renderOpenModal(LeadModal, { lead, onSave });
    expect(screen.getByRole('heading', { name: 'Edit Lead' })).toBeInTheDocument();
    expect(document.getElementById('lead-youthFirstName')).toHaveValue('Avery');

    fireEvent.change(document.getElementById('lead-school')!, { target: { value: 'Updated School' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      dateOfBirth: lead.dateOfBirth,
      school: 'Updated School',
    })));
  });
});
