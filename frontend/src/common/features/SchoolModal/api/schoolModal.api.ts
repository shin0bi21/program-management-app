import type { SetSchoolInput } from '../../../../../../backend/src/features/youth/schools/contracts/school.schemas';
import { apiClient } from '../../../../http/client';
import type { SchoolReference } from '../../../../../../backend/src/common/referenceData/schools/contracts/schoolReferenceData.schemas';

/**
 * Creates a school or renames an existing one and returns the saved record.
 * @param input - Trimmed school name.
 * @param id - Existing school ID; omit to create.
 * @example setSchool({ name: 'Central High' }) // creates a school
 */
export function setSchool(input: SetSchoolInput, id?: SchoolReference['id']): Promise<SchoolReference> {
  return id ? apiClient.put<SchoolReference>(`/schools/${id}`, input) : apiClient.post<SchoolReference>('/schools', input);
}

/**
 * Deletes a school.
 * @param id - SchoolReference to delete.
 * @example deleteSchool('school-1')
 */
export function deleteSchool(id: string): Promise<void> {
  return apiClient.delete<void>(`/schools/${id}`);
}
