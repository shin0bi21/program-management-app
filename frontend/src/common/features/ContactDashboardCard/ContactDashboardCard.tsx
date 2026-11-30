import type { ReactElement, ReactNode } from 'react';
import { DashboardCard } from '../../components/DashboardCard/DashboardCard';
import type { ContactRelationship } from '../../types/contact';
import './ContactDashboardCard.css';

interface ContactDashboardCardProps {
  contact: {
    phoneNumber?: string | null;
    relationship?: ContactRelationship | null;
  } | null;
  selected: boolean;
  action?: ReactNode;
}

/**
 * Formats a contact relationship key for display.
 * @param value - Stored relationship value, or empty/null when unrecorded.
 * @example formatRelationship('guardian') // 'Guardian'
 */
function formatRelationship(value?: ContactRelationship | null): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ') : '—';
}

/**
 * Displays the selected record's primary contact phone number and relationship.
 * @param props - Primary contact summary, selection state, and optional header action.
 * @example <ContactDashboardCard contact={{ phoneNumber: '555-0100', relationship: 'parent' }} selected />
 */
export default function ContactDashboardCard({ contact, selected, action }: ContactDashboardCardProps): ReactElement {
  return (
    <DashboardCard
      title="Primary Contact"
      emptyMessage={selected ? 'No primary contact recorded.' : 'Select a row to view the primary contact.'}
      className="contact-dashboard-card"
      action={action}
    >
      {contact ? (
        <p className="contact-dashboard-card__summary">
          <span>{contact.phoneNumber || '—'}</span>
          <span>{formatRelationship(contact.relationship)}</span>
        </p>
      ) : undefined}
    </DashboardCard>
  );
}
