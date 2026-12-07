/**
 * Turns search-box text into an `ILIKE` pattern that finds rows containing that text, literally.
 * Backslash, `%`, and `_` are escaped; pair the parameter with `ILIKE ... ESCAPE '\'`.
 * @param value - Search text as the user entered it.
 * @example normalizeSearch('100%_off') // '%100\\%\\_off%'
 */
export function normalizeSearch(value: string) {
  return `%${value.replace(/[\\%_]/g, character => `\\${character}`)}%`;
}
