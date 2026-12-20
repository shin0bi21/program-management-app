import { stat } from 'fs/promises';
import { sql } from '../../src/common/db/client.ts';
import { transaction } from '../../src/common/services/dataService.ts';
import { resolveUploadPath } from '../../src/common/services/uploadFileService.ts';

/**
 * Backfills `files.file_size` from disk for rows migrated before byte sizes were stored.
 * Safe to re-run; only updates rows where `file_size IS NULL`.
 */
async function backfillFileSizes() {
  const rows = await sql<{ id: string; storageKey: string }[]>`
    SELECT id, storage_key
    FROM files
    WHERE file_size IS NULL
    ORDER BY created_at
  `;

  let updated = 0;
  let missing = 0;

  for (const row of rows) {
    try {
      const info = await stat(resolveUploadPath(row.storageKey));
      if (info.size <= 0) {
        console.warn(`[backfill-file-sizes] Skipping zero-byte file: ${row.storageKey}`);
        missing++;
        continue;
      }
      await transaction(null, trx => trx`
        UPDATE files
        SET file_size = ${info.size}
        WHERE id = ${row.id} AND file_size IS NULL
      `);
      updated++;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        console.warn(`[backfill-file-sizes] File missing on disk: ${row.storageKey}`);
        missing++;
        continue;
      }
      throw error;
    }
  }

  console.log(`[backfill-file-sizes] Checked ${rows.length} row(s): ${updated} updated, ${missing} skipped.`);
}

backfillFileSizes()
  .catch(error => {
    console.error('[backfill-file-sizes] Failed:', error);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
