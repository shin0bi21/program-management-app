import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../../../app.ts';
import { seedTestUser, deleteTestUser, generateToken, generateExpiredToken } from './accountTestHelpers.ts';
import { sql } from '../../../../common/test/db.ts';
import type { SeededUser } from '../../../../common/test/db.ts';
import * as emailService from '../../../../common/utils/emailService.ts';

const app = buildApp();

describe('Accounts API', () => {
  let adminUser: SeededUser;
  let adminToken: string;

  beforeAll(async () => {
    adminUser = await seedTestUser({ email: `user-admin-${Date.now()}@test.local` });
    adminToken = generateToken(adminUser.userId, 'admin', adminUser.email);
  });

  afterAll(async () => {
    await deleteTestUser(adminUser.userId);
  });

  describe('project manager role', () => {
    it('grants exactly staff permissions plus program management', async () => {
      const grants = await sql<{ role: string; permission: string }[]>`
        SELECT role.name AS role, permission.name AS permission
        FROM user_roles role
        INNER JOIN user_role_has_permissions grant_row ON grant_row.role_id = role.id
        INNER JOIN user_permissions permission ON permission.id = grant_row.permission_id
        WHERE role.name IN ('staff', 'project_manager')
      `;
      const staffPermissions = grants.filter(grant => grant.role === 'staff').map(grant => grant.permission);
      const managerPermissions = grants.filter(grant => grant.role === 'project_manager').map(grant => grant.permission);

      expect(staffPermissions.length).toBeGreaterThan(0);
      expect(managerPermissions.sort()).toEqual([...new Set([...staffPermissions, 'write:programs'])].sort());
    });

    it('lets administrators invite, filter and edit project managers without changing their role', async () => {
      const email = `invite-manager-${Date.now()}@test.local`;
      const created = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: { firstName: 'Project', lastName: 'Manager', email, role: 'project_manager' } });

      expect(created.statusCode).toBe(201);
      try {
        const listed = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, query: { roles: 'project_manager', search: email } });
        expect(listed.statusCode).toBe(200);
        expect(listed.json()).toEqual([expect.objectContaining({ id: created.json().id, role: 'project_manager' })]);

        const updated = await app.inject({ method: 'PUT', url: `/api/accounts/${created.json().id}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { firstName: 'Updated', lastName: 'Manager', email, role: 'project_manager' } });
        expect(updated.statusCode).toBe(200);
        expect(updated.json()).toMatchObject({ firstName: 'Updated', role: 'project_manager' });
      } finally {
        await deleteTestUser(created.json().id);
      }
    });

    it('limits managers to youth account results and youth account management', async () => {
      const manager = await seedTestUser({ role: 'project_manager' });
      const youth = await seedTestUser({ role: 'youth' });
      const managerToken = generateToken(manager.userId, 'project_manager', manager.email);

      try {
        const listed = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${managerToken}` } });
        expect(listed.statusCode).toBe(200);
        expect(listed.json().every((account: { role: string }) => account.role === 'youth')).toBe(true);

        const employeeResults = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${managerToken}` }, query: { roles: 'admin,project_manager,staff' } });
        expect(employeeResults.statusCode).toBe(200);
        expect(employeeResults.json()).toEqual([]);

        const youthStatus = await app.inject({ method: 'PATCH', url: `/api/accounts/${youth.userId}`, headers: { authorization: `Bearer ${managerToken}` } });
        expect(youthStatus.statusCode).toBe(200);
        expect(youthStatus.json().status).toBe('inactive');

        const employeeStatus = await app.inject({ method: 'PATCH', url: `/api/accounts/${manager.userId}`, headers: { authorization: `Bearer ${managerToken}` } });
        expect(employeeStatus.statusCode).toBe(403);

        for (const role of ['staff', 'project_manager', 'admin']) {
          const denied = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${managerToken}` }, payload: { firstName: 'Denied', lastName: 'Employee', email: `denied-${role}-${Date.now()}@test.local`, role } });
          expect(denied.statusCode).toBe(403);
        }

        const deniedEdit = await app.inject({ method: 'PUT', url: `/api/accounts/${manager.userId}`, headers: { authorization: `Bearer ${managerToken}` }, payload: { firstName: 'Denied', lastName: 'Employee', email: manager.email, role: 'admin' } });
        expect(deniedEdit.statusCode).toBe(403);
      } finally {
        await deleteTestUser(youth.userId);
        await deleteTestUser(manager.userId);
      }
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // GET /api/accounts
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('GET /api/accounts', () => {
    it('should require authentication', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/accounts' });
      expect(res.statusCode).toBe(401);
      expect(res.json().error).toMatch(/token/i);
    });

    it('should filter accounts by search, role, and status', async () => {
      const filteredUser = await seedTestUser({
        email: `account-filter-${Date.now()}@test.local`,
        role: 'staff',
      });

      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, query: { search: filteredUser.email, roles: 'staff', statuses: 'active', paginate: 'true' } });

      expect(res.statusCode).toBe(200);
      expect(res.json().rows).toHaveLength(1);
      expect(res.json().rows[0]).toMatchObject({ id: filteredUser.userId, role: 'staff', status: 'active' });

      await deleteTestUser(filteredUser.userId);
    });

    it('should support multiple role selections', async () => {
      const staffUser = await seedTestUser({ email: `multi-role-${Date.now()}@test.local`, role: 'staff' });

      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, query: { roles: 'admin,staff' } });

      expect(res.statusCode).toBe(200);
      expect(res.json().some((account: { id: string }) => account.id === adminUser.userId)).toBe(true);
      expect(res.json().some((account: { id: string }) => account.id === staffUser.userId)).toBe(true);
      expect(res.json().every((account: { role: string }) => ['admin', 'staff'].includes(account.role))).toBe(true);

      await deleteTestUser(staffUser.userId);
    });

    it('should filter by status independently', async () => {
      const inactiveUser = await seedTestUser({ email: `inactive-filter-${Date.now()}@test.local`, role: 'staff' });
      await sql`UPDATE user_credentials SET status = 'inactive' WHERE user_id = ${inactiveUser.userId}`;

      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, query: { statuses: 'inactive' } });

      expect(res.statusCode).toBe(200);
      expect(res.json().some((account: { id: string }) => account.id === inactiveUser.userId)).toBe(true);
      expect(res.json().every((account: { status: string }) => account.status === 'inactive')).toBe(true);

      await deleteTestUser(inactiveUser.userId);
    });

    it('should search partial names case-insensitively', async () => {
      const suffix = Date.now().toString().slice(-6);
      const namedUser = await seedTestUser({
        email: `partial-name-${suffix}@test.local`,
        firstName: `Quartz${suffix}`,
        lastName: 'Searchable',
        role: 'staff',
      });

      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, query: { search: `quartz${suffix.slice(0, 3)}` } });

      expect(res.statusCode).toBe(200);
      expect(res.json().map((account: { id: string }) => account.id)).toContain(namedUser.userId);

      await deleteTestUser(namedUser.userId);
    });

    it('should reject invalid account filter values', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, query: { statuses: 'deleted' } });

      expect(res.statusCode).toBe(400);
      expect(res.json().error).toMatch(/validation/i);
    });

    it('should reject invalid role filters', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, query: { roles: 'owner' } });

      expect(res.statusCode).toBe(400);
      expect(res.json().error).toMatch(/validation/i);
    });

    it('should return only youth accounts to staff', async () => {
      const staffUser = await seedTestUser({ email: `user-staff-${Date.now()}@test.local`, role: 'staff' });
      const youthUser = await seedTestUser({ email: `scoped-youth-${Date.now()}@test.local`, role: 'youth' });
      const staffToken = generateToken(staffUser.userId, 'staff', staffUser.email);

      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${staffToken}` } });
      expect(res.statusCode).toBe(200);
      expect(res.json().some((account: { id: string }) => account.id === youthUser.userId)).toBe(true);
      expect(res.json().every((account: { role: string }) => account.role === 'youth')).toBe(true);

      await deleteTestUser(staffUser.userId);
      await deleteTestUser(youthUser.userId);
    });

    it('should never let a requested role broaden the staff account scope', async () => {
      const staffUser = await seedTestUser({ email: `scoped-staff-${Date.now()}@test.local`, role: 'staff' });
      const staffToken = generateToken(staffUser.userId, 'staff', staffUser.email);

      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${staffToken}` }, query: { roles: 'admin,staff' } });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual([]);

      await deleteTestUser(staffUser.userId);
    });

    it('should reject youth access (403)', async () => {
      const youthUser = await seedTestUser({ email: `user-youth-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = generateToken(youthUser.userId, 'youth', youthUser.email);

      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${youthToken}` } });
      expect(res.statusCode).toBe(403);
      expect(res.json().error).toMatch(/permission/i);

      await deleteTestUser(youthUser.userId);
    });

    it('should reject expired access token (401)', async () => {
      const expiredToken = generateExpiredToken(adminUser.userId);

      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${expiredToken}` } });
      expect(res.statusCode).toBe(401);
      expect(res.json().error).toMatch(/expired/i);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // POST /api/accounts
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('POST /api/accounts', () => {
    const createdUserIds: string[] = [];

    afterAll(async () => {
      for (const id of createdUserIds) {
        await deleteTestUser(id);
      }
    });

    it('should require authentication', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/accounts', payload: { firstName: 'A', lastName: 'B', email: 'a@b.com' } });
      expect(res.statusCode).toBe(401);
    });

    it('should create staff user with valid data (admin)', async () => {
      const uniqueEmail = `create-${Date.now()}@test.local`;
      const [program] = await sql<{ id: string }[]>`
        SELECT id FROM programs WHERE title = 'Drop In'
      `;
      const res = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: {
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

    it('should reject missing firstName', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: { lastName: 'User', email: 'x@x.com' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject missing lastName', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: { firstName: 'Test', email: 'x@x.com' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject invalid email', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: { firstName: 'Test', lastName: 'User', email: 'not-email' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject invalid role', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: { firstName: 'Test', lastName: 'User', email: 'x@x.com', role: 'youth' } });
      expect(res.statusCode).toBe(400);
    });

    it('should reject staff from creating staff (403)', async () => {
      const staffUser = await seedTestUser({ email: `create-staff-${Date.now()}@test.local`, role: 'staff' });
      const staffToken = generateToken(staffUser.userId, 'staff', staffUser.email);

      const res = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${staffToken}` }, payload: {
          firstName: 'Blocked',
          lastName: 'User',
          email: `blocked-${Date.now()}@test.local`,
        } });
      expect(res.statusCode).toBe(403);
      expect(res.json().error).toMatch(/permission/i);

      await deleteTestUser(staffUser.userId);
    });

    it('should reject youth from creating staff (403)', async () => {
      const youthUser = await seedTestUser({ email: `create-youth-${Date.now()}@test.local`, role: 'youth' });
      const youthToken = generateToken(youthUser.userId, 'youth', youthUser.email);

      const res = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${youthToken}` }, payload: {
          firstName: 'Blocked',
          lastName: 'User',
          email: `blocked-${Date.now()}@test.local`,
        } });
      expect(res.statusCode).toBe(403);

      await deleteTestUser(youthUser.userId);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // PUT /api/accounts/:id
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('PUT /api/accounts/:id', () => {
    let testStaffId: string;

    beforeAll(async () => {
      // Create a staff user to update
      const uniqueEmail = `update-staff-${Date.now()}@test.local`;
      const res = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: {
          firstName: 'Original',
          lastName: 'Name',
          email: uniqueEmail,
          role: 'staff',
        } });
      testStaffId = res.json().id;
    });

    afterAll(async () => {
      if (testStaffId) await deleteTestUser(testStaffId);
    });

    it('should update an admin account with explicit program assignments', async () => {
      const [program] = await sql<{ id: string }[]>`
        SELECT id FROM programs WHERE enrollment_required = TRUE ORDER BY title LIMIT 1
      `;
      const res = await app.inject({ method: 'PUT', url: `/api/accounts/${testStaffId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
          firstName: 'Updated',
          lastName: 'Name',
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
      const before = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` } });
      const account = before.json().find((candidate: { id: string }) => candidate.id === testStaffId);

      const res = await app.inject({ method: 'PUT', url: `/api/accounts/${testStaffId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
          firstName: 'Updated Again',
          lastName: 'Name',
          email: account.email,
          role: 'admin',
        } });

      expect(res.statusCode).toBe(200);
      expect(res.json().programIds).toEqual(account.programIds);
    });

    it('should return 404 for an unknown account id', async () => {
      const res = await app.inject({ method: 'PUT', url: '/api/accounts/00000000-0000-0000-0000-000000000000', headers: { authorization: `Bearer ${adminToken}` }, payload: {
          firstName: 'Test',
          lastName: 'User',
          email: 'test@test.local',
          role: 'staff',
        } });

      expect(res.statusCode).toBe(404);
    });

    it('should reject unauthorized staff from updating', async () => {
      const staffUser = await seedTestUser({ email: `staff-update-${Date.now()}@test.local`, role: 'staff' });
      const staffToken = generateToken(staffUser.userId, 'staff', staffUser.email);

      const res = await app.inject({ method: 'PUT', url: `/api/accounts/${testStaffId}`, headers: { authorization: `Bearer ${staffToken}` }, payload: {
          firstName: 'Updated',
          lastName: 'Name',
          email: `update-${Date.now()}@test.local`,
          programIds: [],
          role: 'staff',
        } });

      expect(res.statusCode).toBe(403);

      await deleteTestUser(staffUser.userId);
    });
    describe('audits and mail', () => {
      afterEach(() => vi.restoreAllMocks());

      it('records one canonical account audit per save and each assignment change', async () => {
        const [first, second] = await sql<{ id: string }[]>`
          SELECT id FROM programs WHERE enrollment_required = TRUE ORDER BY title LIMIT 2
        `;
        const payload = { firstName: 'Audited', lastName: 'Staff', email: `audited-${Date.now()}@test.local`, role: 'staff' };
        const created = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...payload, programIds: [first.id] } });
        const accountId = created.json().id;
        try {
          const updated = await app.inject({ method: 'PUT', url: `/api/accounts/${accountId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { ...payload, programIds: [second.id] } });
          expect(updated.statusCode).toBe(200);
          expect(updated.json().programIds).toEqual([second.id]);

          const audits = await sql<{ tableName: string; action: string; oldData: unknown; newData: unknown }[]>`
            SELECT table_name, action, old_data, new_data
            FROM audit_log
            WHERE record_id = ${accountId}
            ORDER BY created_at, table_name DESC, action
          `;
          expect(audits).toEqual([
            { tableName: 'users', action: 'INSERT', oldData: null, newData: created.json() },
            { tableName: 'user_program_assignments', action: 'INSERT', oldData: null, newData: { userId: accountId, programId: first.id } },
            { tableName: 'users', action: 'UPDATE', oldData: created.json(), newData: updated.json() },
            { tableName: 'user_program_assignments', action: 'DELETE', oldData: { userId: accountId, programId: first.id }, newData: null },
            { tableName: 'user_program_assignments', action: 'INSERT', oldData: null, newData: { userId: accountId, programId: second.id } },
          ]);
        } finally {
          await deleteTestUser(accountId);
        }
      });

      it('replaces the invitation when an invited account changes email', async () => {
        const inviteChanged = vi.spyOn(emailService, 'sendInviteEmailChanged').mockResolvedValue(undefined);
        const payload = { firstName: 'Invited', lastName: 'Staff', role: 'staff' };
        const created = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...payload, email: `invited-${Date.now()}@test.local` } });
        const accountId = created.json().id;
        try {
          const email = `invited-moved-${Date.now()}@test.local`;
          const updated = await app.inject({ method: 'PUT', url: `/api/accounts/${accountId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { ...payload, email } });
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
          const updated = await app.inject({ method: 'PUT', url: `/api/accounts/${account.userId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { firstName: 'Active', lastName: 'Staff', email, role: 'staff' } });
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

    it('rejects a create request that names an existing account', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: { id: testStaffId, firstName: 'Stale', lastName: 'Client', email: `stale-${Date.now()}@test.local`, role: 'staff' } });

      expect(res.statusCode).toBe(400);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // DELETE /api/accounts/:id  (revoke pending invite — hard delete)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('DELETE /api/accounts/:id', () => {
    it('should require authentication', async () => {
      const res = await app.inject({ method: 'DELETE', url: '/api/accounts/00000000-0000-0000-0000-000000000000' });
      expect(res.statusCode).toBe(401);
    });

    it('should hard-delete a pending-invite staff user', async () => {
      const uniqueEmail = `delete-${Date.now()}@test.local`;
      const createRes = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: { firstName: 'Delete', lastName: 'Me', email: uniqueEmail, role: 'staff' } });

      expect(createRes.statusCode).toBe(201);
      const staffId = createRes.json().id;

      const deleteRes = await app.inject({ method: 'DELETE', url: `/api/accounts/${staffId}`, headers: { authorization: `Bearer ${adminToken}` } });

      expect(deleteRes.statusCode).toBe(200);

      // User should be completely removed from the database
      const dbCheck = await sql`SELECT id FROM users WHERE id = ${staffId}`;
      expect(dbCheck.length).toBe(0);
    });

    it('should reject DELETE on an activated account (use PATCH instead)', async () => {
      // Seed an active user (active=true, no pending token)
      const activeUser = await seedTestUser({ email: `active-delete-${Date.now()}@test.local`, role: 'staff' });

      const res = await app.inject({ method: 'DELETE', url: `/api/accounts/${activeUser.userId}`, headers: { authorization: `Bearer ${adminToken}` } });

      expect(res.statusCode).toBe(409);
      expect(res.json().error).toMatch(/activated/i);

      await deleteTestUser(activeUser.userId);
    });

    it('should reject delete with invalid id', async () => {
      const res = await app.inject({ method: 'DELETE', url: '/api/accounts/00000000-0000-0000-0000-000000000000', headers: { authorization: `Bearer ${adminToken}` } });

      expect(res.statusCode).toBe(404);
    });

    it('should reject unauthorized staff from deleting', async () => {
      const staffUser = await seedTestUser({ email: `staff-delete-${Date.now()}@test.local`, role: 'staff' });
      const staffToken = generateToken(staffUser.userId, 'staff', staffUser.email);

      const res = await app.inject({ method: 'DELETE', url: `/api/accounts/${staffUser.userId}`, headers: { authorization: `Bearer ${staffToken}` } });

      expect(res.statusCode).toBe(403);

      await deleteTestUser(staffUser.userId);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // PATCH /api/accounts/:id  (toggle active for real accounts)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('PATCH /api/accounts/:id', () => {
    it('should require authentication', async () => {
      const res = await app.inject({ method: 'PATCH', url: '/api/accounts/00000000-0000-0000-0000-000000000000' });
      expect(res.statusCode).toBe(401);
    });

    it('should deactivate an active staff user', async () => {
      const activeUser = await seedTestUser({ email: `toggle-${Date.now()}@test.local`, role: 'staff' });

      const res = await app.inject({ method: 'PATCH', url: `/api/accounts/${activeUser.userId}`, headers: { authorization: `Bearer ${adminToken}` } });

      expect(res.statusCode).toBe(200);
      expect(res.json().status).toBe('inactive');
      expect(res.json().id).toBe(activeUser.userId);

      await deleteTestUser(activeUser.userId);
    });

    it('should reactivate an inactive staff user', async () => {
      const activeUser = await seedTestUser({ email: `toggle2-${Date.now()}@test.local`, role: 'staff' });

      // First deactivate
      await app.inject({ method: 'PATCH', url: `/api/accounts/${activeUser.userId}`, headers: { authorization: `Bearer ${adminToken}` } });

      // Then reactivate
      const res = await app.inject({ method: 'PATCH', url: `/api/accounts/${activeUser.userId}`, headers: { authorization: `Bearer ${adminToken}` } });

      expect(res.statusCode).toBe(200);
      expect(res.json().status).toBe('active');

      await deleteTestUser(activeUser.userId);
    });

    it('should reject PATCH on a pending-invite user', async () => {
      const uniqueEmail = `patch-invite-${Date.now()}@test.local`;
      const createRes = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: { firstName: 'Pending', lastName: 'User', email: uniqueEmail, role: 'staff' } });

      const staffId = createRes.json().id;

      const res = await app.inject({ method: 'PATCH', url: `/api/accounts/${staffId}`, headers: { authorization: `Bearer ${adminToken}` } });

      expect(res.statusCode).toBe(409);
      expect(res.json().error).toMatch(/pending invite/i);

      // Clean up
      await app.inject({ method: 'DELETE', url: `/api/accounts/${staffId}`, headers: { authorization: `Bearer ${adminToken}` } });
    });

    it('should reject invalid id', async () => {
      const res = await app.inject({ method: 'PATCH', url: '/api/accounts/00000000-0000-0000-0000-000000000000', headers: { authorization: `Bearer ${adminToken}` } });

      expect(res.statusCode).toBe(404);
    });

    it('should reject unauthorized staff from toggling active', async () => {
      const targetUser = await seedTestUser({ email: `patch-target-${Date.now()}@test.local`, role: 'staff' });
      const staffUser = await seedTestUser({ email: `patch-user-${Date.now()}@test.local`, role: 'staff' });
      const staffToken = generateToken(staffUser.userId, 'staff', staffUser.email);

      const res = await app.inject({ method: 'PATCH', url: `/api/accounts/${targetUser.userId}`, headers: { authorization: `Bearer ${staffToken}` } });

      expect(res.statusCode).toBe(403);

      await deleteTestUser(targetUser.userId);
      await deleteTestUser(staffUser.userId);
    });
  });
});
