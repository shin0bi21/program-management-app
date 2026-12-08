/**
 * Builds a January 1 birth date that makes a youth the given age today in Toronto.
 * January 1 stays valid in leap years and gives the requested age throughout the year.
 * @param age - Whole years old today.
 * @returns The birth date as YYYY-MM-DD.
 * @example birthDateForAge(14) // '2012-01-01' during 2026
 */
export function birthDateForAge(age: number): string {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  return `${Number(today.slice(0, 4)) - age}-01-01`;
}
