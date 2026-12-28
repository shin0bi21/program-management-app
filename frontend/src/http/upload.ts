/**
 * Builds the standard single-file multipart payload (`file` plus contract-typed metadata fields).
 * Omits `null` and `undefined` fields and JSON-encodes arrays/objects for backend Zod multipart parsing.
 * @param file - File uploaded under the backend's `file` part name.
 * @param fields - Optional contract-typed metadata fields.
 * @example uploadFormData(file, { title: 'Plan', youthIds: ['youth-1'] })
 */
export function uploadFormData<Fields extends Record<string, unknown>>(
  file: File,
  fields?: Fields,
): FormData {
  const form = new FormData();
  form.set('file', file);
  if (!fields) return form;

  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    form.set(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
  }
  return form;
}
