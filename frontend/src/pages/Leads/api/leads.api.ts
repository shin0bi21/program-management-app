import type { ProgramCycleAssignment } from '../../../../../backend/src/contracts/programming/programs/programCycle.schemas';
import { apiClient } from '../../../http/client';
import type { EditableLeadStatus, SetLeadInput } from '../../../../../backend/src/contracts/outreach/leads/lead.schemas';
import type { Lead } from '../types';

export type LeadEnrollmentTarget = Pick<ProgramCycleAssignment, 'programId' | 'cycleId'>;

interface LeadSignUpResult {
  lead: Lead;
  updatedProgramCycle?: ProgramCycleAssignment;
}

/**
 * Creates a new internal lead or updates an existing lead and returns the saved record.
 * @param data - Normalized lead intake fields.
 * @param id - Existing lead ID; omit to create a new lead.
 * @example setLead(input, 'lead-1') // updates an existing lead
 */
export function setLead(data: SetLeadInput, id?: Lead['id']): Promise<Lead> {
  return id ? apiClient.put<Lead>(`/leads/${id}`, data) : apiClient.post<Lead>('/leads', data);
}

/**
 * Updates a lead's lifecycle status and returns the saved record.
 * @param id - Saved lead ID to update.
 * @param status - Editable lifecycle status.
 * @example setLeadStatus('lead-1', 'contacted')
 */
export function setLeadStatus(id: Lead['id'], status: EditableLeadStatus): Promise<Lead> {
  return apiClient.patch<Lead>(`/leads/${id}/status`, { status });
}

/**
 * Deletes a lead and all of its follow-up notes.
 * @param id - Saved lead ID to delete.
 * @example deleteLead('lead-1')
 */
export function deleteLead(id: Lead['id']): Promise<Pick<Lead, 'id'>> {
  return apiClient.delete<Pick<Lead, 'id'>>(`/leads/${id}`);
}

/**
 * Converts a lead into a youth profile, optionally enrolling them in a program cycle.
 * @param id - Saved lead ID to convert.
 * @param programCycle - Target program/cycle pair, or null to create the profile without enrolling.
 * @example signUpLead('lead-1', { programId: 'p-1', cycleId: 'c-1' })
 */
export function signUpLead(
  id: Lead['id'],
  programCycle: LeadEnrollmentTarget | null,
): Promise<LeadSignUpResult> {
  return apiClient.post<LeadSignUpResult>(`/leads/${id}/sign-up`, {
    programId: programCycle?.programId ?? null,
    cycleId: programCycle?.cycleId ?? null,
  });
}
