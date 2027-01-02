import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../../../../app.ts';
import { seedTestUser, deleteTestUser, createTestSession } from '../../../../../common/test/fixtures/accountFixtures.ts';
import { sql } from '../../../../../common/test/db.ts';
import type { SeededUser } from '../../../../../common/test/db.ts';
import * as emailService from '../../../../../common/services/emailService.ts';

const app = buildApp();

describe('Accounts API', () => {
  let adminUser: SeededUser;
  let adminToken: string;

  beforeAll(async () => {
    adminUser = await seedTestUser({ email: `user-admin-${Date.now()}@test.local` });
    adminToken = await createTestSession(adminUser.userId);
  });

  afterAll(async () => {
    await deleteTestUser(adminUser.userId);
  });

  describe('GET /api/accounts', () => {
    it.each([
      ['status', { statuses: 'deleted' }],
      ['role', { roles: 'owner' }],
    ])('rejects an unknown %s filter', async (_filter, query) => {
      const res = await app.inject({ method: 'GET', url: '/api/accounts', cookies: { session: adminToken }, query });

      expect(res.statusCode).toBe(400);
      expect(res.json().error).toMatch(/validation/i);
    });

    it('should filter accounts by search, role, and status', async () => {
      const filteredUser = await seedTestUser({
        email: `account-filter-${Date.now()}@test.local`,
        role: 'staff',
      });

      const res = await app.inject({ method: 'GET', url: '/api/accounts', cookies: { session: adminToken }, query: { search: filteredUser.email, roles: 'staff', statuses: 'active' } });

      expect(res.statusCode).toBe(200);
      expect(res.json().rows).toHaveLength(1);
      expect(res.json().rows[0]).toMatchObject({ id: filteredUser.userId, role: 'staff', status: 'active' });

      await deleteTestUser(filteredUser.userId);
    });
  });

  describe('POST /api/accounts', () => {
    const createdUserIds: string[] = [];

    afterAll(async () => {
      for (const id of createdUserIds) {
        await deleteTestUser(id);
      }
    });

    it.each([
      ['a missing first name', { firstName: undefined }],
      ['a missing last name', { lastName: undefined }],
      ['an invalid email', { email: 'not-email' }],
      ['a youth role', { role: 'youth' }],
    ])('rejects %s', async (_problem, invalidFields) => {
      const res = await app.inject({ method: 'POST', url: '/api/accounts', cookies: { session: adminToken }, payload: {
          firstName: 'Test', lastName: 'User', email: 'rejected@test.local', role: 'staff', ...invalidFields,
        } });
      expect(res.statusCode).toBe(400);
    });

    it('should create staff user with valid data (admin)', async () => {
      const uniqueEmail = `create-${Date.now()}@test.local`;
      const [program] = await sql<{ id: string }[]>`
        SELECT id FROM programs WHERE title = 'Drop In'
      `;
      if (!program) throw new Error('Drop In program missing');
      const res = await app.inject({ method: 'POST', url: '/api/accounts', cookies: { session: adminToken }, payload: {
          firstName: 'Created',
          lastName: 'User',
          email: uniqueEmail,
          role: 'staff',
          programIds: [program.id],
        } });

      expect(res.statusCode).toBe(201);
      expect(res.json().id).toBeDefined();
      expect(res.json().email).toBe(uniqueEmail);
      expect(res.json().programIds).toEqual([program.id]);
      createdUserIds.push(res.json().id);
    });
  });

  describe('PUT /api/accounts/:id', () => {
    const lastName = `Update${Date.now().toString().replace(/[0-9]/g, digit => String.fromCharCode(97 + Number(digit)))}`;
    let testStaffId: string;

    beforeAll(async () => {
      // Create a staff user to update
      const uniqueEmail = `update-staff-${Date.now()}@test.local`;
      const res = await app.inject({ method: 'POST', url: '/api/accounts', cookies: { session: adminToken }, payload: {
          firstName: 'Original',
          lastName,
          email: uniqueEmail,
          role: 'staff',
        } });
      testStaffId = res.json().id;
    });

    afterAll(async () => {
      if (testStaffId) await deleteTestUser(testStaffId);
    });

    it('rejects a create request that names an existing account', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/accounts', cookies: { session: adminToken }, payload: { id: testStaffId, firstName: 'Stale', lastName: 'Client', email: `stale-${Date.now()}@test.local`, role: 'staff' } });

      expect(res.statusCode).toBe(400);
    });

    it('should return 404 for an unknown account id', async () => {
      const res = await app.inject({ method: 'PUT', url: '/api/accounts/00000000-0000-0000-0000-000000000000', cookies: { session: adminToken }, payload: {
          firstName: 'Test',
          lastName: 'User',
          email: 'test@test.local',
          role: 'staff',
        } });

      expect(res.statusCode).toBe(404);
    });

    it('should update an admin account with explicit program assignments', async () => {
      const [program] = await sql<{ id: string }[]>`
        SELECT id FROM programs WHERE enrollment_required = TRUE ORDER BY title LIMIT 1
      `;
      if (!program) throw new Error('Enrollment program missing');
      const res = await app.inject({ method: 'PUT', url: `/api/accounts/${testStaffId}`, cookies: { session: adminToken }, payload: {
          firstName: 'Updated',
          lastName,
          email: `updated-${Date.now()}@test.local`,
          role: 'admin',
          programIds: [program.id],
        } });

      expect(res.statusCode).toBe(200);
      expect(res.json().id).toBe(testStaffId);
      expect(res.json().firstName).toBe('Updated');
      expect(res.json().role).toBe('admin');
      expect(res.json().programIds).toEqual([program.id]);
    });

    it('should preserve admin program assignments when an update omits program IDs', async () => {
      const before = await app.inject({ method: 'GET', url: '/api/accounts', cookies: { session: adminToken }, query: { search: lastName } });
      const account = before.json().rows.find((candidate: { id: string }) => candidate.id === testStaffId);

      const res = await app.inject({ method: 'PUT', url: `/api/accounts/${testStaffId}`, cookies: { session: adminToken }, payload: {
          firstName: 'Updated Again',
          lastName,
          email: account.email,
          role: 'admin',
        } });

      expect(res.statusCode).toBe(200);
      expect(res.json().programIds).toEqual(account.programIds);
    });

    describe('assignments and mail', () => {
      afterEach(() => vi.restoreAllMocks());

      it('replaces a staff account program assignment with another', async () => {
        const [first, second] = await sql<{ id: string }[]>`
          SELECT id FROM programs WHERE enrollment_required = TRUE ORDER BY title LIMIT 2
        `;
        if (!first || !second) throw new Error('Expected two enrollment programs');
        const payload = { firstName: 'Reassigned', lastName: 'Staff', email: `reassigned-${Date.now()}@test.local`, role: 'staff' };
        const created = await app.inject({ method: 'POST', url: '/api/accounts', cookies: { session: adminToken }, payload: { ...payload, programIds: [first.id] } });
        const accountId = created.json().id;
        try {
          const updated = await app.inject({ method: 'PUT', url: `/api/accounts/${accountId}`, cookies: { session: adminToken }, payload: { ...payload, programIds: [second.id] } });
          expect(updated.statusCode).toBe(200);
          expect(updated.json().programIds).toEqual([second.id]);
          expect(await sql`SELECT program_id FROM user_program_assignments WHERE user_id = ${accountId}`)
            .toEqual([{ programId: second.id }]);
        } finally {
          await deleteTestUser(accountId);
        }
      });

      it('replaces the invitation when an invited account changes email', async () => {
        const inviteChanged = vi.spyOn(emailService, 'sendInviteEmailChanged').mockResolvedValue(undefined);
        const payload = { firstName: 'Invited', lastName: 'Staff', role: 'staff' };
        const created = await app.inject({ method: 'POST', url: '/api/accounts', cookies: { session: adminToken }, payload: { ...payload, email: `invited-${Date.now()}@test.local` } });
        const accountId = created.json().id;
        try {
          const email = `invited-moved-${Date.now()}@test.local`;
          const updated = await app.inject({ method: 'PUT', url: `/api/accounts/${accountId}`, cookies: { session: adminToken }, payload: { ...payload, email } });
          expect(updated.statusCode).toBe(200);
          expect(updated.json()).toMatchObject({ email, status: 'invited' });

          const tokens = await sql`SELECT id FROM user_password_reset_tokens WHERE user_id = ${accountId} AND used_at IS NULL`;
          expect(tokens).toHaveLength(1);
          expect(inviteChanged).toHaveBeenCalledExactlyOnceWith(email, 'Invited', expect.stringContaining('/reset-password?token='));
        } finally {
          await deleteTestUser(accountId);
        }
      });

      it('notifies both addresses when an active account changes email', async () => {
        const oldAddress = vi.spyOn(emailService, 'sendEmailChangedOldAddress').mockResolvedValue(undefined);
        const newAddress = vi.spyOn(emailService, 'sendEmailChangedNewAddress').mockResolvedValue(undefined);
        const account = await seedTestUser({ email: `active-${Date.now()}@test.local`, role: 'staff' });
        try {
          const email = `active-moved-${Date.now()}@test.local`;
          const updated = await app.inject({ method: 'PUT', url: `/api/accounts/${account.userId}`, cookies: { session: adminToken }, payload: { firstName: 'Active', lastName: 'Staff', email, role: 'staff' } });
          expect(updated.statusCode).toBe(200);
          expect(oldAddress).toHaveBeenCalledExactlyOnceWith(account.email, 'Active', email);
          expect(newAddress).toHaveBeenCalledExactlyOnceWith(email, 'Active');

          const tokens = await sql`SELECT id FROM user_password_reset_tokens WHERE user_id = ${account.userId}`;
          expect(tokens).toHaveLength(0);
        } finally {
          await deleteTestUser(account.userId);
        }
      });
    });
  });

  describe('PATCH /api/accounts/:id/status', () => {
    const setStatus = (id: string, payload: object) => app.inject({
      method: 'PATCH',
      url: `/api/accounts/${id}/status`,
      cookies: { session: adminToken },
      payload,
    });

    it('should reject a missing or invited status', async () => {
      const staff = await seedTestUser({ email: `status-body-${Date.now()}@test.local`, role: 'staff' });

      try {
        expect((await setStatus(staff.userId, {})).statusCode).toBe(400);
        expect((await setStatus(staff.userId, { status: 'invited' })).statusCode).toBe(400);
      } finally {
        await deleteTestUser(staff.userId);
      }
    });

    it('should return 404 for an unknown account', async () => {
      const res = await setStatus('00000000-0000-0000-0000-000000000000', { status: 'inactive' });
      expect(res.statusCode).toBe(404);
    });

    it('should reject a status change on a pending-invite user', async () => {
      const uniqueEmail = `patch-invite-${Date.now()}@test.local`;
      const createRes = await app.inject({ method: 'POST', url: '/api/accounts', cookies: { session: adminToken }, payload: { firstName: 'Pending', lastName: 'User', email: uniqueEmail, role: 'staff' } });
      const staffId = createRes.json().id;

      try {
        const res = await setStatus(staffId, { status: 'active' });
        expect(res.statusCode).toBe(409);
        expect(res.json().error).toMatch(/pending invite/i);
      } finally {
        await app.inject({ method: 'DELETE', url: `/api/accounts/${staffId}`, cookies: { session: adminToken } });
      }
    });

    it('should apply the requested status and leave a repeated request unchanged', async () => {
      const staff = await seedTestUser({ email: `status-${Date.now()}@test.local`, role: 'staff' });

      try {
        const deactivated = await setStatus(staff.userId, { status: 'inactive' });
        expect(deactivated.statusCode).toBe(200);
        expect(deactivated.json()).toMatchObject({ id: staff.userId, status: 'inactive' });

        const repeated = await setStatus(staff.userId, { status: 'inactive' });
        expect(repeated.statusCode).toBe(200);
        expect(repeated.json().status).toBe('inactive');

        const reactivated = await setStatus(staff.userId, { status: 'active' });
        expect(reactivated.statusCode).toBe(200);
        expect(reactivated.json().status).toBe('active');
      } finally {
        await deleteTestUser(staff.userId);
      }
    });
  });

  describe('DELETE /api/accounts/:id', () => {
    it('should return 404 for an unknown account', async () => {
      const res = await app.inject({ method: 'DELETE', url: '/api/accounts/00000000-0000-0000-0000-000000000000', cookies: { session: adminToken } });

      expect(res.statusCode).toBe(404);
    });

    it('should reject DELETE on an activated account (use PATCH instead)', async () => {
      // Seed an active user (active=true, no pending token)
      const activeUser = await seedTestUser({ email: `active-delete-${Date.now()}@test.local`, role: 'staff' });

      const res = await app.inject({ method: 'DELETE', url: `/api/accounts/${activeUser.userId}`, cookies: { session: adminToken } });

      expect(res.statusCode).toBe(409);
      expect(res.json().error).toMatch(/activated/i);

      await deleteTestUser(activeUser.userId);
    });

    it('should hard-delete a pending-invite staff user', async () => {
      const uniqueEmail = `delete-${Date.now()}@test.local`;
      const createRes = await app.inject({ method: 'POST', url: '/api/accounts', cookies: { session: adminToken }, payload: { firstName: 'Delete', lastName: 'Me', email: uniqueEmail, role: 'staff' } });

      expect(createRes.statusCode).toBe(201);
      const staffId = createRes.json().id;

      const deleteRes = await app.inject({ method: 'DELETE', url: `/api/accounts/${staffId}`, cookies: { session: adminToken } });

      expect(deleteRes.statusCode).toBe(204);
      expect(deleteRes.body).toBe('');

      // User should be completely removed from the database
      const dbCheck = await sql`SELECT id FROM users WHERE id = ${staffId}`;
      expect(dbCheck.length).toBe(0);
    });
  });
});
