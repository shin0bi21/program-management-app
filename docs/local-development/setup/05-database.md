# 5. Connect to the Local Database

Keep the local Docker database running while connecting from DBeaver or Beekeeper Studio.

## Create a PostgreSQL Connection

1. Create a new **PostgreSQL** connection in your database client.
2. Enter the values below. Use the database name and credentials from your local
   root `.env`. The examples match a [fresh local setup](03-environment.md).

| Connection Field | Where to Find It | Example |
|---|---|---|
| Host | Loopback address on your computer | `127.0.0.1` |
| Port | Port published by the Docker `db` service | `5432` |
| Database | `DB_NAME` in `.env` | `myapp_db` |
| Username | `DB_USER` in `.env` | `local_app` |
| Password | `DB_PASSWORD` in `.env` | `local_password` |

Fill in **Database** explicitly. If you leave it blank, the client can default
to the username. The `db` hostname in `.env` is for connections between Docker
containers. Clients running on your computer use `127.0.0.1`.

3. Test the connection. If DBeaver prompts you to download the PostgreSQL driver,
   allow the download.
4. Save the working connection as **Be Original — Local**.

## Find the Application Tables

Expand your connection, then find your database's **Schemas → public → Tables**.
Open a table such as `users` and select its **Data** tab. After the administrator
setup has completed, the local administrator should appear in `users`.

This connection is to your development database. The test database uses port
`5433`; leave it separate from the database you use to run the application.
Use a [project migration](../../backend/01-database.md#step-1-create-a-migration-file) for schema changes.

## If the Connection Fails

In the VS Code terminal, from the project root, check:

```bash
docker compose ps db
docker compose logs --tail=50 db
```

- **Connection refused.** Check that `db` is running and that the client uses its
  published port, normally `5432`.
- **Database does not exist.** Check **Database** against `DB_NAME`. If the error
  names your username, enter the database name explicitly.
- **Password authentication failed.** Check `DB_USER` and `DB_PASSWORD` against
  the local credentials PostgreSQL expects. Docker initializes a fresh volume
  with your local `.env` values. For an existing volume, use the local
  credentials it already has and preserve the volume's data.
