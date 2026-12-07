import { getSheetsClient } from './client.ts';
import type { ReadSheetOptions, WriteSheetOptions, AppendSheetOptions, SheetRow } from './types.ts';

export { getSheetsClient, resetSheetsClient } from './client.ts';
export type { SheetRow, ReadSheetOptions, WriteSheetOptions, AppendSheetOptions } from './types.ts';

/**
 * Reads a range from a sheet and returns rows of cell values.
 * Empty cells are omitted from trailing positions per the Sheets API default.
 * @param options - Spreadsheet ID and A1 range to read.
 * @returns Array of rows returned by the Sheets API.
 * @example const rows = await readSheet({ spreadsheetId: 'id', range: 'Sheet1!A1:Z' });
 */
export async function readSheet({ spreadsheetId, range }: ReadSheetOptions): Promise<SheetRow[]> {
  const sheets = getSheetsClient();
  const res = await sheets.spreadsheets.values.get({ spreadsheetId, range });
  return (res.data.values as SheetRow[]) ?? [];
}

/**
 * Overwrites a range in a sheet with the given values using RAW input (no formula parsing).
 * @param options - Spreadsheet ID, A1 range, and rows to write.
 * @returns Nothing once the update succeeds.
 * @example await writeSheet({ spreadsheetId: 'id', range: 'Sheet1!A1', values: [['Name']] });
 */
export async function writeSheet({ spreadsheetId, range, values }: WriteSheetOptions): Promise<void> {
  const sheets = getSheetsClient();
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range,
    valueInputOption: 'RAW',
    requestBody: { values },
  });
}

/**
 * Appends rows to a sheet after the last row containing data.
 * Useful for import scripts that add new records without overwriting existing ones.
 * @param options - Spreadsheet ID, target sheet or range, and rows to append.
 * @returns Nothing once the append succeeds.
 * @example await appendToSheet({ spreadsheetId: 'id', range: 'Sheet1', values: [['Ada']] });
 */
export async function appendToSheet({ spreadsheetId, range, values }: AppendSheetOptions): Promise<void> {
  const sheets = getSheetsClient();
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values },
  });
}
