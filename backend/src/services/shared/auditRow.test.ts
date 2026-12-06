import crypto from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteTestUser, seedTestUser, sql } from '../../../tests/shared/db';
import { asTransactionSql } from '../../db/client';
import { upsertRecord } from './auditRow';

const AUDIT_COLUMNS = ['created_by', 'updated_by', 'created_at', 'updated_at'];

describe('auditRow', () => {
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

  it('keeps audit columns last in base order, with required timestamps, on every data table', async () => {
    const tables = await sql<{ tableName: string; columns: string[]; nullable: string[] }[]>`
      SELECT
        table_name,
        array_agg(column_name::text ORDER BY ordinal_position) AS columns,
        array_agg(column_name::text ORDER BY ordinal_position) FILTER (WHERE is_nullable = 'YES') AS nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name IN (SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE')
      GROUP BY table_name
      HAVING bool_or(column_name IN ('created_by', 'updated_at'))
    `;

    expect(tables.length).toBeGreaterThan(0);
    const mismatches = tables.filter(({ columns, nullable }) =>
      JSON.stringify(columns.slice(-AUDIT_COLUMNS.length)) !== JSON.stringify(AUDIT_COLUMNS)
      || nullable?.some(column => column === 'created_at' || column === 'updated_at'),
    ).map(({ tableName }) => tableName);
    expect(mismatches).toEqual([]);
  });

  it('creates with both audit users, then updates fields while preserving creation metadata', async () => {
    const save = (values: Record<string, unknown>, userId: string, id?: string) =>
      sql.begin(tx => upsertRecord(asTransactionSql(tx), 'programs', values, {
        id, userId, createOnly: { enrollmentRequired: false },
      }));

    const [created] = await save({ title: `Upsert ${crypto.randomUUID()}` }, creatorId);
    programId = created.id;
    const [before] = await sql`SELECT created_at, updated_at FROM programs WHERE id = ${programId}`;
    const title = `Upsert edited ${crypto.randomUUID()}`;
    const [updated] = await save({ title, enrollmentRequired: true }, editorId, programId);

    expect(updated.id).toBe(programId);
    const [stored] = await sql`
      SELECT title, enrollment_required, created_at, updated_at, created_by, updated_by
      FROM programs
      WHERE id = ${programId}
    `;
    expect(stored).toMatchObject({
      title, enrollmentRequired: true, createdAt: before.createdAt, createdBy: creatorId, updatedBy: editorId,
    });
    expect(stored.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
  });
});
