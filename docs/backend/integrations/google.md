# Google Integrations

Use the helpers in [backend/integrations/google](../../../backend/integrations/google/)
for script-only Google API utilities outside the HTTP request path.

Shared authentication lives directly under `backend/integrations/google/`, while
product-specific clients and helpers are nested by service (currently `sheets/`,
with future services such as Gmail or Calendar placed beside it).

## Set Up Access

1. In [Google Cloud Console](https://console.cloud.google.com/), create a service account
   under **IAM & Admin → Service Accounts** and download its JSON key.
2. Enable the required Google APIs for the project (for example, **Google Sheets API**).
3. Encode the key and set `GOOGLE_SERVICE_ACCOUNT_JSON` in the root `.env`:

   ```bash
   base64 -i your-service-account-key.json | tr -d '\n'
   ```

4. Grant the service account access to the target resource (for Sheets, share the
   spreadsheet as Viewer for reads or Editor for writes). Keep the key and `.env` out of Git.
5. Recreate the local backend container after changing `.env`, following
   [Start the Containers](../../local-development/setup/04-containers.md#which-command-to-use).

`GOOGLE_SERVICE_ACCOUNT_JSON` is required only when running Google integration scripts.
Normal server operation does not need it.

## Shared Google Layer

[auth.ts](../../../backend/integrations/google/auth.ts) owns outbound guards
(`DISABLE_OUTBOUND`) and `GOOGLE_SERVICE_ACCOUNT_JSON` decoding through
`createGoogleAuth(scopes)`. New Google service integrations should build on
`createGoogleAuth` inside their own subfolder under `backend/integrations/google/<service>/`.

## Google Sheets

### Check the Connection

Run from the repository root with the local backend container running:

```bash
docker compose exec backend npx tsx integrations/google/sheets/test-connection.ts <spreadsheet-id>
```

The spreadsheet ID is the value between `/d/` and `/edit` in its URL. The smoke test reads
metadata and prints the spreadsheet title and tab names.

| Failure | Check |
|---|---|
| Environment variable missing | Set `GOOGLE_SERVICE_ACCOUNT_JSON` and recreate the backend container |
| Credentials cannot be decoded | Re-encode the complete service account JSON key |
| Permission denied | Share the spreadsheet with the service account email |
| Spreadsheet not found | Check the spreadsheet ID and account access |

### Read or Change Cells

| Helper | Behavior |
|---|---|
| `readSheet({ spreadsheetId, range })` | Return rows of cell values; trailing empty cells may be omitted |
| `writeSheet({ spreadsheetId, range, values })` | Overwrite the cells covered by `values`, leaving other cells untouched |
| `appendToSheet({ spreadsheetId, range, values })` | Insert rows after the table's existing data |

Ranges use A1 notation, such as `Sheet1!A2:F`. Writes use raw values without formula parsing.
See the [Sheets helper implementation](../../../backend/integrations/google/sheets/index.ts) and
[option types](../../../backend/integrations/google/sheets/types.ts) for the complete API.
Use `getSheetsClient()` from the same module for operations outside these helpers.

### Add a Script

Follow [Script Structure](../../coding-standards/scripts.md) for workflow placement,
CLI help, helper order, and the runtime entrypoint guard.

Place Sheets scripts under `backend/integrations/google/sheets/`. For example,
`backend/integrations/google/sheets/read-roster.ts`:

```ts
import 'dotenv/config';
import { readSheet } from './index';
import { errorForLog } from '../../../src/common/errors';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
    console.log(usage());
    return;
  }
  if (args.length !== 1 || args[0].startsWith('-')) throw new Error(usage());

  const spreadsheetId = args[0];
  if (!spreadsheetId) throw new Error('Provide a spreadsheet ID');

  const rows = await readSheet({ spreadsheetId, range: 'Sheet1!A2:F' });
  console.log(`Read ${rows.length} rows`);
}

function usage(): string {
  return 'Usage: npx tsx integrations/google/sheets/read-roster.ts <spreadsheet-id> | --help';
}

if (require.main === module) {
  main().catch((error: Error) => {
    console.error('[GoogleSheets] Error reading roster', errorForLog(error));
    process.exitCode = 1;
  });
}
```

Run it with `docker compose exec backend npx tsx integrations/google/sheets/read-roster.ts <spreadsheet-id>`.
Validate spreadsheet values before importing them. If a script opens the database client,
close it with `await sql.end()` in `finally` so failures also release the connection pool.
