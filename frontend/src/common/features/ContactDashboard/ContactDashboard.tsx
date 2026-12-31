import type { ReactNode } from 'react';
import { Dashboard } from '../../components/Dashboard/Dashboard';
import type { ContactRelationship } from '../../../../../backend/src/common/contracts/validation/contact';
import './ContactDashboard.css';

interface ContactDashboardProps {
  contact: {
    phoneNumber?: string | null;
    relationship?: ContactRelationship | null;
  } | null;
  recordName: 'lead' | 'youth';
  selected: boolean;
  action?: ReactNode;
}

/**
 * Displays the selected record's primary contact phone number and relationship.
 * @param props - Primary contact summary, the page's record name, selection state, and optional header action.
 * @example <ContactDashboard contact={{ phoneNumber: '555-0100', relationship: 'parent' }} recordName="youth" selected />
 */
export default function ContactDashboard({ contact, recordName, selected, action }: ContactDashboardProps) {
  return (
    <Dashboard
      title="Primary Contact"
      emptyMessage={selected ? 'No primary contact recorded.' : `Select a ${recordName} to view the primary contact.`}
      className="contact-dashboard"
      action={action}
    >
      {contact ? (
        <p className="summary">
          <span>{contact.phoneNumber || '—'}</span>
          <span>{formatRelationship(contact.relationship)}</span>
        </p>
      ) : undefined}
    </Dashboard>
  );
}

/**
 * Formats a contact relationship key for display.
 * @param value - Stored relationship value, or empty/null when unrecorded.
 * @example formatRelationship('guardian') // 'Guardian'
 */
function formatRelationship(value?: ContactRelationship | null) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ') : '—';
}
