import type { SetSchoolInput } from '../../../../../../backend/src/contracts/youth/school.schemas';
import { apiClient } from '../../../../http/client';
import type { School } from '../types';

/**
 * Creates a school or renames an existing one and returns the saved record.
 * @param input - Trimmed school name.
 * @param id - Existing school ID; omit to create.
 * @example setSchool({ name: 'Central High' }) // creates a school
 */
export function setSchool(input: SetSchoolInput, id?: School['id']): Promise<School> {
  return id ? apiClient.put<School>(`/schools/${id}`, input) : apiClient.post<School>('/schools', input);
}

/**
 * Deletes a school.
 * @param id - School to delete.
 * @example deleteSchool('school-1')
 */
export function deleteSchool(id: string): Promise<void> {
  return apiClient.delete<void>(`/schools/${id}`);
}
