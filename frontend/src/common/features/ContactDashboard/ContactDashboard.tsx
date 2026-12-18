import type { ReactNode } from 'react';
import { Dashboard } from '../../components/Dashboard/Dashboard';
import type { ContactRelationship } from '../../../../../backend/src/common/contracts/validation/contact';
import './ContactDashboard.css';

interface ContactDashboardProps {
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
function formatRelationship(value?: ContactRelationship | null) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ') : '—';
}

/**
 * Displays the selected record's primary contact phone number and relationship.
 * @param props - Primary contact summary, selection state, and optional header action.
 * @example <ContactDashboard contact={{ phoneNumber: '555-0100', relationship: 'parent' }} selected />
 */
export default function ContactDashboard({ contact, selected, action }: ContactDashboardProps) {
  return (
    <Dashboard
      title="Primary Contact"
      emptyMessage={selected ? 'No primary contact recorded.' : 'Select a row to view the primary contact.'}
      className="contact-dashboard"
      action={action}
    >
      {contact ? (
        <p className="contact-dashboard__summary">
          <span>{contact.phoneNumber || '—'}</span>
          <span>{formatRelationship(contact.relationship)}</span>
        </p>
      ) : undefined}
    </Dashboard>
  );
}
