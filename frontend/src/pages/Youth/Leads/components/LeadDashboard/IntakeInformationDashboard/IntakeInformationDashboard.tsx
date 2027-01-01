import Dashboard from '../../../../../../common/components/Dashboard/Dashboard';
import Modal, { type ModalContentProps } from '../../../../../../common/components/Modal/Modal';
import useOpenModal from '../../../../../../common/components/Modal/hooks/useOpenModal';
import type { Lead } from '../../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import './IntakeInformationDashboard.css';

interface IntakeInformationDashboardProps {
  lead: Lead | null;
}

/**
 * Shows whether the selected lead provided intake information and opens its text.
 * @param props.lead - Selected lead, or null when no row is selected.
 * @example <IntakeInformationDashboard lead={selection.selectedLead} />
 */
export default function IntakeInformationDashboard({ lead }: IntakeInformationDashboardProps) {
  const openModal = useOpenModal(lead?.id);
  const notes = lead?.notes?.trim();

  return <Dashboard
    title="Intake Information"
    emptyMessage={lead ? undefined : 'Select a lead to view intake information.'}
    details={[{ label: 'Intake Information', value: notes ? 'Provided' : 'Not provided' }]}
    actions={[{
      label: 'View',
      ariaLabel: 'View intake information',
      disabled: !notes,
      onClick: () => { if (notes) openModal(IntakeInformationModal, { notes }); },
    }]}
  />;
}

interface IntakeInformationModalProps {
  notes: string;
}

/** Opens the text submitted with the lead. */
function IntakeInformationModal(data: IntakeInformationModalProps) {
  return <Modal data={data} title="Intake Information" content={IntakeInformation} />;
}

/** Shows the submitted text with its line breaks. */
function IntakeInformation({ data }: ModalContentProps<IntakeInformationModalProps, never>) {
  return <p className="intake-information">{data.notes}</p>;
}
