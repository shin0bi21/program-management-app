import type { ContactRelationship } from '../../../common/types/contact';
import { apiClient } from '../../../http/client';
import type { RequestOptions } from '../../../http/client';
import type { YouthSessionNote } from '../../Programming/Sessions/types';
import type { CursorPage, CursorRequest } from '../../../query/types';
import type {
  YouthFilters,
  YouthProfileNote,
  YouthProfileNoteCategory,
  YouthSortKey,
} from '../types';
import type { YouthProfile } from '../types';

export interface SetYouthInput {
  id?: string;
  firstName: string;
  lastName: string;
  email?: string;
  dateOfBirth?: string | null;
  schoolId?: string;
  addresses?: Array<{ address: string }>;
  contacts?: Array<{
    id?: string;
    phoneNumber: string;
    type: ContactRelationship;
  }>;
}

export function getYouth(
  id: undefined,
  filters: YouthFilters,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<YouthSortKey>,
): Promise<CursorPage<YouthProfile>>;
export function getYouth(id: string, filters?: YouthFilters, opts?: RequestOptions): Promise<YouthProfile>;
export function getYouth(id?: undefined, filters?: YouthFilters, opts?: RequestOptions): Promise<YouthProfile[]>;
export function getYouth(
  id?: string,
  filters: YouthFilters = {},
  opts?: RequestOptions,
  pagination?: CursorRequest<YouthSortKey>,
) {
  const params = new URLSearchParams();
  if (id) params.set('id', id);
  applyYouthFilters(params, filters);
  if (pagination) {
    params.set('sort', pagination.key);
    params.set('direction', pagination.direction);
    params.set('paginate', 'true');
    if (pagination.cursor) params.set('cursor', pagination.cursor);
  }
  const query = params.toString();
  const path = `/youth${query ? `?${query}` : ''}`;
  if (pagination) {
    return opts
      ? apiClient.get<CursorPage<YouthProfile>>(path, opts)
      : apiClient.get<CursorPage<YouthProfile>>(path);
  }
  if (id) {
    return opts
      ? apiClient.get<YouthProfile>(path, opts)
      : apiClient.get<YouthProfile>(path);
  }
  return opts
    ? apiClient.get<YouthProfile[]>(path, opts)
    : apiClient.get<YouthProfile[]>(path);
}

/**
 * Adds applied Youth selections to the list request, omitting empty restrictions.
 * @param params - Request parameters to extend.
 * @param filters - Search text and selected program, cycle, and school IDs.
 * @example applyYouthFilters(params, { schoolIds: ['school-1'] }) // schoolIds=school-1
 */
function applyYouthFilters(params: URLSearchParams, filters: YouthFilters) {
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  if (filters.programIds?.length) params.set('programIds', filters.programIds.join(','));
  if (filters.cycleIds?.length) params.set('cycleIds', filters.cycleIds.join(','));
  if (filters.schoolIds?.length) params.set('schoolIds', filters.schoolIds.join(','));
}

export function setYouth(data: SetYouthInput) {
  return apiClient.post<YouthProfile>('/youth', data);
}

export function setYouthContacts(id: string, contacts: NonNullable<SetYouthInput['contacts']>) {
  return apiClient.put<YouthProfile>(`/youth/${id}/contacts`, { contacts });
}

export function getYouthSessionNotes(id: string, opts?: RequestOptions) {
  const path = `/youth/${id}/session-notes`;
  return opts ? apiClient.get<YouthSessionNote[]>(path, opts) : apiClient.get<YouthSessionNote[]>(path);
}

export function inviteYouth(id: string, email: string) {
  return apiClient.post<YouthProfile['account']>(`/youth/${id}/invite`, { email });
}

export interface SetYouthProfileNoteInput {
  category: YouthProfileNoteCategory;
  details: string;
}

export function getYouthProfileNotes(id: string, opts?: RequestOptions) {
  const path = `/youth/${id}/notes`;
  return opts ? apiClient.get<YouthProfileNote[]>(path, opts) : apiClient.get<YouthProfileNote[]>(path);
}

export function setYouthProfileNote(id: string, data: SetYouthProfileNoteInput, noteId?: string) {
  return noteId
    ? apiClient.put<YouthProfileNote>(`/youth/${id}/notes/${noteId}`, data)
    : apiClient.post<YouthProfileNote>(`/youth/${id}/notes`, data);
}

export function deleteYouthProfileNote(id: string, noteId: string) {
  return apiClient.delete<void>(`/youth/${id}/notes/${noteId}`);
}
