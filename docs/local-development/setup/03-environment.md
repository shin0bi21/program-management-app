# 3. Set Up Your Environment File

For a fresh local setup, create `.env` in the project root from `.env.example`.
Run this from the VS Code terminal:

```bash
cp .env.example .env
```

Open the new `.env` file in VS Code. Keep the example database settings and set
the local secret and administrator details below. Server credentials belong in
the server's environment.

For an existing Docker database, use the local database name and credentials
that PostgreSQL already has. See [Connect to the Local Database](05-database.md#if-the-connection-fails).

## Generate Your Secret

Generate the value for `JWT_SECRET`, which hashes the IP addresses in the
sign-in log, with:

```bash
docker run --rm node:24-alpine node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Copy the printed value into `.env`, replacing the text after `JWT_SECRET=`. Keep
it on one line. The first run may download the Node image; the command does not
require Node.js installed on your computer.

## Set Your Administrator Details

Replace these values with the details for your local account:

| Setting | What to Enter |
|---|---|
| `ADMIN_EMAIL` | The email address you will use to sign in locally |
| `ADMIN_PASSWORD` | A password for your local administrator account |
| `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME` | Your first and last name |

Save `.env`. The application will use these details to create your account in
the Docker setup step.
