# 4. Start the Containers

Before you start, complete [Set Up Your Environment File](03-environment.md).
Compose needs the root `.env` to find its services and create your account.

Open a terminal in the `program-management-app` root directory and run:

```bash
docker compose up -d --build
```

Docker Compose reads `docker-compose.dev.yml`, named by `COMPOSE_FILE` in `.env`,
to work out which services to start.
`--build` builds the required images, and `-d` keeps the services running in the
background so you can keep using the terminal.

The local services have these container names:

| Compose Service | Container Name |
|---|---|
| `frontend` | `frontend` |
| `backend` | `backend` |
| `db` | `database` |
| `db_test` | `test_database` |
| `nginx` | `nginx` |
| `docs` | `docs` |

## Open the Application

Once the database is ready, the backend installs its dependencies, applies
migrations, and creates your administrator before it serves requests. On first
start this can take a few minutes. Follow its progress with:

```bash
docker compose logs -f backend
```

Continue when the log prints `Server running on`, then press `Ctrl+C` to stop
following it; the containers keep running. If that line never appears, follow
[Check Application Startup](06-troubleshooting.md#browser-cannot-connect).

1. Open <http://localhost:5001/health>. It should report `status: ok` and
   `db: connected`.
2. Open <http://localhost:5173> to see the application.
3. Sign in with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` you entered in `.env`.

## Troubleshooting Initial Setup

If startup fails, follow [Troubleshoot Initial Setup](06-troubleshooting.md) for
error messages, commands, and the setup step to return to after each fix.

## Stop the Application

From the project root, stop the containers without deleting stored data:

```bash
docker compose down
```

## Which Command to Use

| Change or task | Command |
|---|---|
| Frontend React, TypeScript, or CSS | No command normally; Vite reloads it |
| Frontend Vite or TypeScript configuration, or `.env` | `docker compose restart frontend` |
| Backend TypeScript or compiler configuration | `docker compose restart backend` |
| Root `.env` used by the backend | `docker compose up -d --force-recreate backend` |
| Pull frontend lockfile changes | `docker compose exec frontend npm ci`, then restart frontend |
| Pull backend lockfile changes | `docker compose exec backend npm ci`, then restart backend |
| Intentionally add a frontend package | `docker compose exec frontend npm install <package>`, then restart frontend |
| Intentionally add a backend package | `docker compose exec backend npm install <package>`, then restart backend |
| Change a Dockerfile | `docker compose up -d --build <service>` |
| Change Compose service configuration | `docker compose up -d --force-recreate <service>` |

The frontend and backend source directories are bind-mounted into their
containers. The frontend also mounts `backend/src/` read-only at `/backend/src`
so relative imports resolve to feature and shared contracts. Vite serves files
from those contract directories. Each container uses a named Docker volume for
`/app/node_modules`, so installing dependencies on the host does not update the
running containers.

The backend runs `tsx` without a file watcher. Source changes therefore
need a backend restart. A container restart does not reload values supplied by
Compose's `env_file`; recreate the backend after changing the root `.env`.
