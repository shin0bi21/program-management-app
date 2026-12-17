import { useMemo } from 'react';
import type { CellContext } from '@tanstack/react-table';

import Label, { type LabelTone } from '../../../../../common/components/Label/Label';
import ActionsMenu, { type ActionItem } from '../../../../../common/components/ActionsMenu/ActionsMenu';
import type { TableColumnDef } from '../../../../../common/components/Table/Table.types';
import { formatShortDate } from '../../../../../common/utils/date';
import { editableLeadStatusSchema, type LeadOrigin, type LeadStatus } from '../../../../../../../backend/src/contracts/outreach/leads/lead.schemas';
import type { Lead } from '../../../types';
import { formatLeadLabel } from '../../../utils/leadLabels';
import type useLeadActions from '../../../hooks/actions/useLeadActions';

const statusTones = {
  new: 'attention',
  contacted: 'neutral',
  eligible: 'info',
  ineligible: 'negative',
  deferred: 'attention',
  closed: 'neutral',
  signed_up: 'positive',
} as const satisfies Record<LeadStatus, LabelTone>;

interface UseLeadTableOptions {
  origin: LeadOrigin;
  canWrite: boolean;
  actions: Pick<ReturnType<typeof useLeadActions>, 'edit' | 'delete' | 'signUp' | 'setStatus'>;
}

/**
 * Supplies lead columns and permitted intake, signup, and lifecycle actions.
 * @param options - Origin, write capability, and page-coordinated lead commands.
 * @example useLeadTable({ origin, canWrite, actions }) // converted leads offer Edit only
 */
export default function useLeadTable({
  origin,
  canWrite,
  actions,
}: UseLeadTableOptions) {
  const { edit, delete: deleteLead, signUp, setStatus } = actions;

  return useMemo<TableColumnDef<Lead>[]>(() => [
    { id: 'firstName', header: 'First Name', accessorFn: lead => lead.youthFirstName },
    { id: 'lastName', header: 'Last Name', accessorFn: lead => lead.youthLastName },
    ...(origin === 'external' ? [{
      id: 'submittedByRole',
      header: 'Filled Out By',
      accessorFn: (lead: Lead) => formatLeadLabel(lead.submittedByRole),
    }] : []),
    { id: 'school', header: 'School', accessorFn: lead => lead.school },
    { id: 'program', header: 'Eligible Program', accessorFn: lead => lead.recommendedProgram ?? '—' },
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
      id: 'actions' as const,
      size: 40,
      enableResizing: false,
      enableHiding: false,
      header: '',
      cell: ({ row: { original: lead } }: CellContext<Lead, unknown>) => {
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
    }] : []),
  ], [canWrite, deleteLead, edit, origin, setStatus, signUp]);
}
