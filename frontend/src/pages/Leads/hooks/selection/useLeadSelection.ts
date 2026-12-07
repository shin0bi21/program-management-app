import { useCallback, useState } from 'react';
import type { Lead } from '../../types';

export interface LeadSelection {
  selectedLead: Lead | null;
  selectedLeadId: Lead['id'] | null;
  selectLead: (lead: Lead | null) => void;
  updateSelectedLead: (lead: Lead) => void;
  removeSelectedLead: (leadId: Lead['id']) => void;
}

/**
 * Keeps the clicked lead as dashboard context across table filters.
 * @example selection.selectLead(row) // dashboard requests use row.id
 */
export default function useLeadSelection(): LeadSelection {
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  const selectLead = useCallback((lead: Lead | null) => setSelectedLead(lead), []);
  const updateSelectedLead = useCallback((lead: Lead) => {
    setSelectedLead(current => current?.id === lead.id ? lead : current);
  }, []);
  const removeSelectedLead = useCallback((leadId: Lead['id']) => {
    setSelectedLead(current => current?.id === leadId ? null : current);
  }, []);

  return {
    selectedLead,
    selectedLeadId: selectedLead?.id ?? null,
    selectLead,
    updateSelectedLead,
    removeSelectedLead,
  };
}
