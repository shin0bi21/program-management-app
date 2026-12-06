import crypto from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteTestUser, seedTestUser, sql } from '../../../tests/shared/db';
import { asTransactionSql } from '../../db/client';
import { upsertRecord } from './upsertRecord';

describe('upsertRecord', () => {
  let creatorId: string;
  let editorId: string;
  let programId: string;

  beforeAll(async () => {
    creatorId = (await seedTestUser({ role: 'admin' })).userId;
    editorId = (await seedTestUser({ role: 'admin' })).userId;
  });

  afterAll(async () => {
    await sql`DELETE FROM programs WHERE id = ${programId}`;
    await deleteTestUser(editorId);
    await deleteTestUser(creatorId);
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
