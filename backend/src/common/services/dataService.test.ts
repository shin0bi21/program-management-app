import crypto from 'crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ConflictError, InternalServerError, NotFoundError } from '../errors.ts';
import { deleteTestUser, seedTestUser, sql } from '../test/db.ts';
import { sql as appSql, type QuerySql } from '../db/client.ts';
import { transaction, insertRow, updateRow, deleteRow, lockRow, validateRow } from './dataService.ts';

const AUDIT_COLUMNS = ['created_by', 'created_at'];

interface SchoolRow {
  id: string;
  name: string;
}

// Tables outside the audit: the audit itself, the migration ledger, security logs, UI preferences, and sessions and codes.
// Every other table must carry the audit triggers; add a new table here only when it is one of these kinds.
const SYSTEM_TABLES = [
  'audit_log', 'auth_log', 'schema_migrations', 'user_auth_codes',
  'user_password_reset_tokens', 'user_preferences', 'user_sessions', 'user_trusted_devices',
];

interface AuditRow {
  createdBy: string | null;
  changes: { table: string; old: Record<string, unknown> | null; new: Record<string, unknown> | null }[];
}

describe('dataService', () => {
  let userId: string;
  let editorId: string;
  const createdIds: string[] = [];

  const readSchool = (query: QuerySql, id: string) =>
    query<SchoolRow[]>`SELECT id, name FROM schools WHERE id = ${id}`;
  const saveSchool = (name: string, id?: string, actorId = userId, read = readSchool) => transaction(
    actorId,
    async trx => {
      if (id !== undefined) await lockRow(trx, 'schools', id, () => read(trx, id), 'School not found');
      const row = id === undefined
        ? await insertRow(trx, 'schools', { name })
        : await updateRow(trx, 'schools', { name }, id);
      return validateRow(await read(trx, row.id), 'schools');
    },
  );
  const auditRows = (recordId: string) => sql<AuditRow[]>`
    SELECT created_by, changes
    FROM audit_log
    WHERE changes::jsonb @> ${sql.json([{ new: { id: recordId } }])}
      OR changes::jsonb @> ${sql.json([{ old: { id: recordId } }])}
    ORDER BY created_at
  `;
  const stamps = async (id: string) => {
    const [row] = await sql<{ createdBy: string; createdAt: string }[]>`
      SELECT created_by, created_at FROM schools WHERE id = ${id}
    `;
    if (!row) throw new Error(`Missing school ${id}`);
    return row;
  };

  beforeAll(async () => {
    userId = (await seedTestUser({ role: 'admin' })).userId;
    editorId = (await seedTestUser({ role: 'admin' })).userId;
  });

  afterAll(async () => {
    if (createdIds.length) {
      await sql`DELETE FROM schools WHERE id = ANY(${sql.array(createdIds)}::uuid[])`;
    }
    await deleteTestUser(editorId);
    await deleteTestUser(userId);
  });

  it('audits a create and an edit as separate transactions while preserving creation stamps on the row', async () => {
    const created = await saveSchool(`Audited School ${Date.now()}`);
    createdIds.push(created.id);
    const createdStamps = await stamps(created.id);
    const renamed = await saveSchool(`Renamed School ${Date.now()}`, created.id, editorId);

    expect(await auditRows(created.id)).toEqual([
      { createdBy: userId, changes: [{ table: 'schools', old: null, new: { ...created } }] },
      { createdBy: editorId, changes: [{ table: 'schools', old: { ...created }, new: { ...renamed } }] },
    ]);
    expect(await stamps(created.id)).toEqual({ createdBy: userId, createdAt: createdStamps.createdAt });
  });

  it('leaves creation stamps and the audit untouched when a save changes nothing', async () => {
    const school = await saveSchool(`Unchanged School ${Date.now()}`);
    createdIds.push(school.id);
    const before = await stamps(school.id);

    await saveSchool(school.name, school.id, editorId);

    expect(await stamps(school.id)).toEqual(before);
    expect(await auditRows(school.id)).toHaveLength(1);
  });

  it('returns the saved row or throws 500 when a post-write read returns no row', () => {
    const row = { id: 'school-1', name: 'Central' };
    expect(validateRow([row], 'schools')).toBe(row);
    expect(() => validateRow([], 'schools')).toThrow(InternalServerError);
  });

  it('records every row change of one transaction on one audit row, in write order', async () => {
    const [first, second] = await transaction(userId, async trx => {
      const inserted = await trx<SchoolRow[]>`
        INSERT INTO schools ${trx([{ name: `Merge A ${Date.now()}` }, { name: `Merge B ${Date.now()}` }])}
        RETURNING id, name
      `;
      if (!inserted[0] || !inserted[1]) throw new Error('Expected two inserted schools');
      await deleteRow(trx, 'schools', inserted[1].id);
      return [inserted[0], inserted[1]] as const;
    });
    createdIds.push(first.id);

    const [row] = await auditRows(second.id);
    expect(row?.changes).toEqual([
      { table: 'schools', old: null, new: { ...first } },
      { table: 'schools', old: null, new: { ...second } },
      { table: 'schools', old: { ...second }, new: null },
    ]);
    expect(row?.changes.map(change => Object.keys(change))).toEqual(Array(3).fill(['table', 'old', 'new']));
  });

  it('audits composite-key link tables without requiring a surrogate id column', async () => {
    const [program] = await sql<{ id: string }[]>`
      INSERT INTO programs (title)
      VALUES (${`Composite Audit ${crypto.randomUUID()}`})
      RETURNING id
    `;
    if (!program) throw new Error('Expected inserted program');

    try {
      await transaction(userId, async trx => {
        await trx`INSERT INTO user_program_assignments ${trx({ userId: editorId, programId: program.id })}`;
      });
      await transaction(editorId, async trx => {
        await trx`
          DELETE FROM user_program_assignments
          WHERE user_id = ${editorId} AND program_id = ${program.id}
        `;
      });

      const linkAudits = await sql<AuditRow[]>`
        SELECT created_by, changes
        FROM audit_log
        WHERE changes::jsonb @> ${sql.json([{ table: 'user_program_assignments', new: { program_id: program.id } }])}
          OR changes::jsonb @> ${sql.json([{ table: 'user_program_assignments', old: { program_id: program.id } }])}
        ORDER BY created_at
      `;
      expect(linkAudits).toEqual([
        {
          createdBy: userId,
          changes: [{ table: 'user_program_assignments', old: null, new: { userId: editorId, programId: program.id } }],
        },
        {
          createdBy: editorId,
          changes: [{ table: 'user_program_assignments', old: { userId: editorId, programId: program.id }, new: null }],
        },
      ]);
    } finally {
      await sql`DELETE FROM programs WHERE id = ${program.id}`;
    }
  });

  it('returns the locked previous row from lockRow for an existing-only update', async () => {
    const school = await saveSchool(`Focused School ${Date.now()}`);
    createdIds.push(school.id);

    const updated = await transaction(userId, async trx => {
      const previous = await lockRow(trx, 'schools', school.id, () => readSchool(trx, school.id), 'School not found');
      const row = await updateRow(trx, 'schools', { name: `${previous.name} (renamed)` }, school.id);
      return validateRow(await readSchool(trx, row.id), 'schools');
    });

    expect(updated).toEqual({ id: school.id, name: `${school.name} (renamed)` });
    expect((await auditRows(school.id)).at(-1)?.changes).toEqual([
      { table: 'schools', old: { ...school }, new: { ...updated } },
    ]);
  });

  it('serializes concurrent saves of one record, so each write receives the last committed row', async () => {
    const school = await saveSchool(`Locked School ${crypto.randomUUID()}`);
    createdIds.push(school.id);
    const holder = Promise.withResolvers<number>();
    const release = Promise.withResolvers<void>();
    const appendToName = (suffix: string, hold = false) => transaction(userId, async trx => {
      const previous = await lockRow(trx, 'schools', school.id, () => readSchool(trx, school.id), 'School not found');
      if (hold) {
        const [session] = await trx<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
        if (!session) throw new Error('Expected backend pid');
        holder.resolve(session.pid);
        await release.promise;
      }

      const row = await updateRow(trx, 'schools', { name: `${previous.name} ${suffix}` }, school.id);
      return validateRow(await readSchool(trx, row.id), 'schools');
    });

    // The first save holds the row lock until the second save is queued behind it.
    const first = appendToName('A', true);
    const holderPid = await holder.promise;
    const second = appendToName('B');
    await vi.waitFor(async () => {
      expect(await sql`SELECT pid FROM pg_stat_activity WHERE ${holderPid} = ANY(pg_blocking_pids(pid))`).toHaveLength(1);
    });
    release.resolve();

    expect(await Promise.all([first, second])).toEqual([
      { id: school.id, name: `${school.name} A` },
      { id: school.id, name: `${school.name} A B` },
    ]);
  });

  it('rejects an unknown or unreadable target without writing a record or audit', async () => {
    const missingId = '00000000-0000-0000-0000-000000000000';
    await expect(saveSchool('Ghost School', missingId)).rejects.toBeInstanceOf(NotFoundError);
    expect(await auditRows(missingId)).toEqual([]);

    const school = await saveSchool(`Scoped School ${Date.now()}`);
    createdIds.push(school.id);
    const outOfScope = (query: QuerySql) => query<SchoolRow[]>`SELECT id, name FROM schools WHERE FALSE`;
    await expect(saveSchool('Hidden rename', school.id, userId, outOfScope)).rejects.toBeInstanceOf(NotFoundError);
    expect(await readSchool(sql, school.id)).toEqual([school]);
  });

  it('translates constraint rejections without deleting referenced records, then deletes and audits once unlinked', async () => {
    const school = await saveSchool(`Removable School ${Date.now()}`);
    createdIds.push(school.id);
    const youth = await seedTestUser({ role: 'youth' });
    await sql`INSERT INTO youth_profiles (user_id, school_id) VALUES (${youth.userId}, ${school.id})`;
    const remove = () => transaction(
      userId,
      async trx => {
        const previous = await lockRow(trx, 'schools', school.id, () => readSchool(trx, school.id), 'School not found');
        await deleteRow(trx, 'schools', school.id);
        return previous;
      },
      { fk_youth_profiles_school: 'School is linked to a youth profile' },
    );

    try {
      await expect(remove()).rejects.toMatchObject({ status: 409, message: 'School is linked to a youth profile' });
      expect(await readSchool(sql, school.id)).toEqual([school]);

      await sql`DELETE FROM youth_profiles WHERE user_id = ${youth.userId}`;
      await expect(remove()).resolves.toEqual(school);
      expect(await readSchool(sql, school.id)).toEqual([]);
      expect((await auditRows(school.id)).at(-1)).toEqual({
        createdBy: userId, changes: [{ table: 'schools', old: { ...school }, new: null }],
      });
    } finally {
      await deleteTestUser(youth.userId);
    }
  });

  it('rejects app writes to audited tables outside a data service transaction', async () => {
    await expect(appSql`INSERT INTO schools (name) VALUES (${`Untracked ${Date.now()}`})`)
      .rejects.toThrow('must run in a data service transaction');
  });

  it('commits neither the record nor its audit when the operation fails after writing', async () => {
    const name = `Rolled Back School ${crypto.randomUUID()}`;

    await expect(transaction(userId, async trx => {
      await insertRow(trx, 'schools', { name });
      throw new ConflictError('Rejected after the write');
    })).rejects.toBeInstanceOf(ConflictError);

    expect(await sql`SELECT id FROM schools WHERE name = ${name}`).toEqual([]);
    expect(await sql`SELECT id FROM audit_log WHERE changes::jsonb @> ${sql.json([{ table: 'schools', new: { name } }])}`).toEqual([]);
  });

  it('keeps credential secrets and login bookkeeping out of the audit', async () => {
    const { userId: accountId } = await seedTestUser({ role: 'staff' });
    const credentialAudits = () => sql<AuditRow[]>`
      SELECT created_by, changes
      FROM audit_log
      WHERE created_by = ${accountId}
        AND changes::jsonb @> ${sql.json([{ table: 'user_credentials', new: { user_id: accountId } }])}
    `;

    try {
      // A login that changes only excluded columns records nothing.
      await transaction(accountId, trx => trx`
        UPDATE user_credentials
        SET last_login = NOW(), failed_login_attempts = 2, locked_until = NOW()
        WHERE user_id = ${accountId}
      `);
      expect(await credentialAudits()).toEqual([]);

      // A reset records the status change without the old or new password hash.
      await transaction(accountId, trx => trx`
        UPDATE user_credentials
        SET password_hash = ${'replacement-hash'}, status = 'inactive'
        WHERE user_id = ${accountId}
      `);
      const [reset] = await credentialAudits();
      const change = reset?.changes[0];
      expect(reset?.changes).toEqual([{
        table: 'user_credentials',
        old: expect.objectContaining({ userId: accountId, status: 'active' }),
        new: expect.objectContaining({ userId: accountId, status: 'inactive' }),
      }]);
      const secretKeys = ['passwordHash', 'lastLogin', 'failedLoginAttempts', 'lockedUntil'];
      for (const values of [change?.old, change?.new]) {
        expect(Object.keys(values ?? {}).filter(key => secretKeys.includes(key))).toEqual([]);
      }
    } finally {
      await deleteTestUser(accountId);
    }
  });

  it('attaches the audit triggers to every table except the system tables and indexes audit_log changes', async () => {
    const tables = await sql<{ tableName: string }[]>`
      SELECT t.table_name
      FROM information_schema.tables t
      WHERE t.table_schema = 'public'
        AND t.table_type = 'BASE TABLE'
        AND t.table_name <> 'base_table'
        AND NOT EXISTS (
          SELECT 1
          FROM pg_trigger trigger
          WHERE trigger.tgrelid = format('public.%I', t.table_name)::regclass
            AND trigger.tgname IN ('audit_stamp', 'audit_change')
          HAVING COUNT(*) = 2
        )
      ORDER BY t.table_name
    `;
    expect(tables.map(({ tableName }) => tableName)).toEqual(SYSTEM_TABLES);

    const indexes = await sql<{ indexname: string }[]>`
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = 'public' AND tablename = 'audit_log'
      ORDER BY indexname
    `;
    expect(indexes.map(({ indexname }) => indexname)).toEqual([
      'audit_log_pkey',
      'audit_log_transaction_id_key',
      'idx_audit_log_changes',
      'idx_audit_log_created_at',
      'idx_audit_log_created_by',
    ]);
  });
});

describe('write and creation audit columns', () => {
  let creatorId: string;
  let editorId: string;
  let programId: string;

  beforeAll(async () => {
    creatorId = (await seedTestUser({ role: 'admin' })).userId;
    editorId = (await seedTestUser({ role: 'admin' })).userId;
  });

  afterAll(async () => {
    if (programId) await sql`DELETE FROM programs WHERE id = ${programId}`;
    await deleteTestUser(editorId);
    await deleteTestUser(creatorId);
  });

  it('keeps created_by and required created_at last, with no updated_by or updated_at, on every data and audit table', async () => {
    const tables = await sql<{ tableName: string; columns: string[]; nullable: string[] }[]>`
      SELECT
        table_name,
        array_agg(column_name::text ORDER BY ordinal_position) AS columns,
        array_agg(column_name::text ORDER BY ordinal_position) FILTER (WHERE is_nullable = 'YES') AS nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name IN (SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE')
      GROUP BY table_name
      HAVING bool_or(column_name IN ('created_by', 'updated_by', 'updated_at'))
    `;

    expect(tables.length).toBeGreaterThan(0);
    const mismatches = tables.filter(({ columns, nullable }) => (
      JSON.stringify(columns.slice(-AUDIT_COLUMNS.length)) !== JSON.stringify(AUDIT_COLUMNS)
      || columns.includes('updated_by')
      || columns.includes('updated_at')
      || nullable?.includes('created_at')
    )).map(({ tableName }) => tableName);
    expect(mismatches).toEqual([]);
  });

  it('stamps creation metadata on insert and preserves it across subsequent partial updates', async () => {
    const created = await transaction(creatorId, trx => insertRow(trx, 'programs', {
      title: `Write ${crypto.randomUUID()}`,
      enrollmentRequired: false,
    }));
    programId = created.id;
    const [before] = await sql<{ createdAt: string; createdBy: string }[]>`
      SELECT created_at, created_by FROM programs WHERE id = ${programId}
    `;

    // Only update enrollmentRequired — verifies partial UPDATE does not require title or overwrite creation stamps.
    const updated = await transaction(editorId, trx => updateRow(trx, 'programs', {
      enrollmentRequired: true,
    }, programId));

    expect(updated.id).toBe(programId);
    const [stored] = await sql`
      SELECT enrollment_required, created_at, created_by
      FROM programs
      WHERE id = ${programId}
    `;
    expect(stored).toEqual({
      enrollmentRequired: true,
      createdAt: before?.createdAt,
      createdBy: creatorId,
    });
  });
});
