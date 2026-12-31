import { useQueryClient } from '@tanstack/react-query';

import type { YouthProfile } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import Button from '../../../../../common/components/Button/Button';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import ContactDashboard from '../../../../../common/features/ContactDashboard/ContactDashboard';
import { replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import YouthModal from '../../YouthModal/YouthModal';

interface YouthContactDashboardProps {
  queryKey: readonly unknown[];
  youth: YouthProfile | null;
  canWrite: boolean;
  onSaved: (youth: YouthProfile) => void;
}

/**
 * Displays the selected youth's primary contact and opens its editor.
 * @param props - Page namespace for Youth queries, selected youth, write permission, and a callback
 * that receives the saved profile.
 * @example <YouthContactDashboard queryKey={['youth']} youth={youth} canWrite onSaved={updateSelectedProfile} />
 */
export default function YouthContactDashboard({ queryKey, youth, canWrite, onSaved }: YouthContactDashboardProps) {
  const queryClient = useQueryClient();
  const openModal = useOpenModal(youth?.id);
  const contact = youth?.contacts?.[0];

  /** Opens the contact editor for the selected youth. */
  function editContact() {
    if (!youth) return;

    openModal(YouthModal, {
      mode: 'contact',
      youthData: youth,
      onSaved: saved => {
        replaceInfiniteListRow(queryClient, [...queryKey, 'table'], saved);
        onSaved(saved);
      },
    });
  }

  return <ContactDashboard
    contact={contact ? { phoneNumber: contact.phoneNumber, relationship: contact.type } : null}
    recordName="youth"
    selected={youth !== null}
    action={canWrite ? <Button
      size="sm"
      variant="secondary"
      disabled={!youth}
      aria-label="Manage primary contact"
      onClick={editContact}
    >Manage</Button> : undefined}
  />;
}
