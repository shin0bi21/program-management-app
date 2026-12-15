import { apiClient } from '../../../http/client';
import type { RequestOptions } from '../../../http/client';
import type {
  YouthAddress,
  YouthContact,
  YouthProfile,
  YouthProfileNote,
} from '../types';

/** Saved address to keep (with its ID) or new address to add. */
type SetYouthAddressInput = Pick<YouthAddress, 'address'> & Partial<Pick<YouthAddress, 'id'>>;

/** Saved contact to keep (with its ID) or new contact to add; saved contacts require a phone number. */
export type SetYouthContactInput = Pick<YouthContact, 'type'> & Partial<Pick<YouthContact, 'id'>> & {
  phoneNumber: NonNullable<YouthContact['phoneNumber']>;
};

export type SetYouthInput = Pick<YouthProfile, 'firstName' | 'lastName' | 'dateOfBirth'> & {
  email?: NonNullable<YouthProfile['account']>['email'];
  schoolId?: NonNullable<YouthProfile['schoolId']>;
  addresses: SetYouthAddressInput[];
  contacts: SetYouthContactInput[];
};

export type SetYouthProfileNoteInput = Pick<YouthProfileNote, 'category' | 'details'>;

/**
 * Creates or replaces a Youth profile with its addresses and contacts and returns the saved profile.
 * Omitted addresses and contacts are removed; an email invites the youth to an account.
 * @param input - Validated profile fields.
 * @param id - Existing profile ID; omit to create.
 * @example setYouth(input, 'youth-1') // updates an existing profile
 */
export function setYouth(input: SetYouthInput, id?: YouthProfile['id']): Promise<YouthProfile> {
  return id ? apiClient.put<YouthProfile>(`/youth/${id}`, input) : apiClient.post<YouthProfile>('/youth', input);
}

/**
 * Replaces only a saved profile's contacts and returns the saved profile.
 * @param id - Youth whose contacts are replaced.
 * @param contacts - Complete contact list; omitted saved contacts are removed.
 * @example setYouthContacts('youth-1', [{ phoneNumber: '4165550100', type: 'parent' }])
 */
export function setYouthContacts(id: YouthProfile['id'], contacts: SetYouthContactInput[]): Promise<YouthProfile> {
  return apiClient.put<YouthProfile>(`/youth/${id}/contacts`, { contacts });
}

/**
 * Loads a youth's profile notes, newest first.
 * @param id - Youth whose notes are requested.
 * @param opts - Request cancellation options from the consuming query.
 * @example getYouthProfileNotes('youth-1', { signal })
 */
export function getYouthProfileNotes(id: YouthProfile['id'], opts?: RequestOptions): Promise<YouthProfileNote[]> {
  return apiClient.get<YouthProfileNote[]>(`/youth/${id}/notes`, opts);
}

/**
 * Creates or replaces a profile note and returns the saved note.
 * @param id - Youth the note belongs to.
 * @param input - Note category and trimmed details.
 * @param noteId - Existing note ID; omit to create.
 * @example setYouthProfileNote('youth-1', { category: 'health', details: 'Asthma inhaler.' })
 */
export function setYouthProfileNote(
  id: YouthProfile['id'],
  input: SetYouthProfileNoteInput,
  noteId?: YouthProfileNote['id'],
): Promise<YouthProfileNote> {
  return noteId
    ? apiClient.put<YouthProfileNote>(`/youth/${id}/notes/${noteId}`, input)
    : apiClient.post<YouthProfileNote>(`/youth/${id}/notes`, input);
}

/**
 * Deletes a profile note.
 * @param id - Youth the note belongs to.
 * @param noteId - Note confirmed for deletion.
 * @example deleteYouthProfileNote('youth-1', 'note-1')
 */
export function deleteYouthProfileNote(id: YouthProfile['id'], noteId: YouthProfileNote['id']): Promise<void> {
  return apiClient.delete(`/youth/${id}/notes/${noteId}`);
}
