import { useMemo } from 'react';

import Label, { type LabelTone } from '../../../../../common/components/Label/Label';
import ActionsMenu, { type ActionItem } from '../../../../../common/components/ActionsMenu/ActionsMenu';
import type { TableColumnDef } from '../../../../../common/components/Table/Table';
import { ACTIONS_COLUMN } from '../../../../../common/components/Table/table.utils';
import { formatShortDate } from '../../../../../common/utils/date';
import { editableLeadStatusSchema, type EditableLeadStatus, type LeadStatus, type Lead } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import { formatLeadLabel } from '../../../utils/leadLabels';

const statusTones = {
  new: 'warning',
  contacted: 'muted',
  eligible: 'info',
  ineligible: 'danger',
  deferred: 'warning',
  closed: 'muted',
  signed_up: 'success',
} as const satisfies Record<LeadStatus, LabelTone>;

interface UseLeadTableOptions {
  canWrite: boolean;
  actions: {
    edit: (lead: Lead) => void;
    delete: (lead: Lead) => void;
    signUp: (lead: Lead) => void;
    setStatus: (lead: Lead, status: EditableLeadStatus) => Promise<void>;
  };
}

/**
 * Supplies lead columns and permitted intake, signup, and lifecycle actions.
 * @param options - Page write permission and the table's lead callbacks.
 * @example useLeadTable({ canWrite, actions }) // converted leads offer Edit only
 */
export default function useLeadTable({
  canWrite,
  actions,
}: UseLeadTableOptions) {
  const { edit, delete: deleteLead, signUp, setStatus } = actions;

  return useMemo<TableColumnDef<Lead>[]>(() => [
    { id: 'firstName', header: 'First Name', accessorFn: lead => lead.youthFirstName },
    { id: 'lastName', header: 'Last Name', accessorFn: lead => lead.youthLastName },
    { id: 'dateOfBirth', header: 'Date of Birth', accessorFn: lead => lead.dateOfBirth ? formatShortDate(lead.dateOfBirth) : '—', size: 150 },
    { id: 'school', header: 'School', accessorFn: lead => lead.school },
    { id: 'contact', header: 'Primary Contact', accessorFn: lead => lead.contactPhoneNumber },
    { id: 'relationship', header: 'Relationship', accessorFn: lead => formatLeadLabel(lead.contactRelationship) },
    { id: 'submittedByRole', header: 'Filled Out By', accessorFn: lead => formatLeadLabel(lead.submittedByRole) },
    {
      id: 'status',
      header: 'Status',
      size: 120,
      accessorFn: lead => lead.status,
      cell: ({ row: { original: lead } }) => (
        <Label tone={statusTones[lead.status]}>{formatLeadLabel(lead.status)}</Label>
      ),
    },
    { id: 'created', header: 'Created', size: 130, accessorFn: lead => formatShortDate(lead.createdAt) },
    ...(canWrite ? [{
      ...ACTIONS_COLUMN,
      cell: ({ row: { original: lead } }) => {
        const items: ActionItem[] = [
          { id: 'edit', label: 'Edit', onClick: () => edit(lead) },
        ];
        const isConverted = lead.status === 'signed_up' || lead.convertedYouthId !== null;
        if (!isConverted) {
          items.push(
            { id: 'delete', label: 'Delete', variant: 'danger', onClick: () => deleteLead(lead) },
            { id: 'sign-up', label: 'Sign Up', groupStart: true, onClick: () => signUp(lead) },
            ...editableLeadStatusSchema.options.filter(status => status !== lead.status).map((status, index) => ({
              id: status,
              label: `Mark ${formatLeadLabel(status)}`,
              groupStart: index === 0,
              onClick: () => void setStatus(lead, status),
            })),
          );
        }

        return <ActionsMenu
          ariaLabel={`More actions for ${lead.youthFirstName} ${lead.youthLastName}`}
          items={items}
        />;
      },
    } satisfies TableColumnDef<Lead>] : []),
  ], [canWrite, deleteLead, edit, setStatus, signUp]);
}
