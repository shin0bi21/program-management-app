import { google } from 'googleapis';
import type { sheets_v4 } from 'googleapis';
import { assertOutboundAllowed, createGoogleAuth } from '../auth.ts';

const SHEETS_SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];

let sheetsClient: sheets_v4.Sheets | null = null;

/**
 * Returns an authenticated Google Sheets client.
 *
 * Lazy-initialised — the client is created on first call and reused.
 * Delegates outbound guards and credential decoding to backend/integrations/google/auth.ts.
 *
 * Used by backend/integrations/google/sheets tooling; not part of the live API server.
 * @returns The cached client, creating it from the environment on first use.
 * @example const sheets = getSheetsClient();
 */
export function getSheetsClient(): sheets_v4.Sheets {
  assertOutboundAllowed();
  if (sheetsClient) return sheetsClient;

  const auth = createGoogleAuth(SHEETS_SCOPES);
  sheetsClient = google.sheets({ version: 'v4', auth });
  return sheetsClient;
}

/**
 * Clears the cached client so the next call reads credentials from the environment.
 * @returns Nothing; subsequent calls to getSheetsClient create a new client.
 * @example resetSheetsClient();
 */
export function resetSheetsClient(): void {
  sheetsClient = null;
}
