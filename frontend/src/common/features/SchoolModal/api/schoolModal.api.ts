import { apiClient } from '../../../../http/client';
import type { School } from '../types';

interface SetSchoolInput {
  id?: string;
  name: string;
}

/**
 * Creates a school, or renames an existing one when its id is supplied, and returns the saved record.
 * @param school - Trimmed school name, plus the id of the school being renamed.
 * @example setSchool({ name: 'Central High' }) // creates a school
 */
export function setSchool(school: SetSchoolInput): Promise<School> {
  return apiClient.post<School>('/schools', school);
}

/**
 * Deletes a school.
 * @param id - School to delete.
 * @example deleteSchool('school-1')
 */
export function deleteSchool(id: string): Promise<void> {
  return apiClient.delete<void>(`/schools/${id}`);
}
