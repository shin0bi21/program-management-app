/**
 * Adds a record's saved choices to the loaded ones, so a form never loses a value the user can no longer pick.
 * @param options - Choices the user can pick now.
 * @param savedOptions - Choices saved on the edited record.
 * @example withSavedOptions([{ id: 'b', label: 'B' }], [{ id: 'a', label: 'A' }]) // A, then B
 */
export function withSavedOptions<T extends { id: string }>(options: readonly T[], savedOptions: readonly T[] = []) {
  const missing = savedOptions.filter(saved => !options.some(option => option.id === saved.id));
  return missing.length ? [...missing, ...options] : options;
}
