/**
 * Formats an underscore-separated lead status, submitter role, or contact relationship as capitalized words.
 * @param value - Nonempty underscore-separated identifier.
 * @example formatLeadLabel('signed_up') // 'Signed Up'
 */
export function formatLeadLabel(value: string) {
  return value
    .split('_')
    .map(part => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}
