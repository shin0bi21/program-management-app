/**
 * PostgreSQL child-process connection settings shared by migration and snapshot scripts.
 */

/**
 * Validates a PostgreSQL URL and returns private child-process connection settings; invalid URLs throw.
 * Credentials stay in the child environment, never argv or recovery files. Sessions are tagged as the
 * `migration` audit operation, so migration and seed writes to audited tables are recorded, not rejected.
 * @param databaseUrl - postgres:// or postgresql:// connection URL.
 * @param databaseOverride - Database to connect to instead of the URL's path, such as 'postgres' for maintenance.
 * @example databaseEnvironment('postgres://user:secret@db/app').PGDATABASE // 'app'
 */
export function databaseEnvironment(databaseUrl: string, databaseOverride?: string): NodeJS.ProcessEnv {
  const url = new URL(databaseUrl);
  const database = databaseOverride ?? decodeURIComponent(url.pathname.slice(1));
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !database) {
    throw new Error('Invalid PostgreSQL connection configuration');
  }

  return {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: database,
    PGOPTIONS: `${process.env.PGOPTIONS ?? ''} -c app.audit_operation=migration`.trim(),
    ...(url.searchParams.has('sslmode') ? { PGSSLMODE: url.searchParams.get('sslmode')! } : {}),
  };
}
