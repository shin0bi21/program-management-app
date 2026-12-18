import { Temporal } from 'temporal-polyfill';

/**
 * Formats a saved clock time without timezone conversion.
 * @param value - Session clock time using HH:mm.
 * @example formatSessionTime('17:30') // '5:30 p.m.' (locale spacing may vary)
 */
export function formatSessionTime(value: string) {
  return Temporal.PlainTime.from(value).toLocaleString('en-CA', { hour: 'numeric', minute: '2-digit' });
}
