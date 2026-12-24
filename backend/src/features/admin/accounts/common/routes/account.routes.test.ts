import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../../../../app.ts';
import { seedTestUser, deleteTestUser, generateToken } from '../../../../../common/test/fixtures/accountFixtures.ts';
import { sql } from '../../../../../common/test/db.ts';
import type { SeededUser } from '../../../../../common/test/db.ts';
import * as emailService from '../../../../../common/utils/emailService.ts';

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
        expect(listed.json().rows).toEqual([expect.objectContaining({ id: created.json().id, role: 'project_manager' })]);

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
        expect(listed.json().rows.every((account: { role: string }) => account.role === 'youth')).toBe(true);

        const employeeResults = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${managerToken}` }, query: { roles: 'admin,project_manager,staff' } });
        expect(employeeResults.statusCode).toBe(200);
        expect(employeeResults.json().rows).toEqual([]);

        const youthStatus = await app.inject({ method: 'PATCH', url: `/api/accounts/${youth.userId}/status`, headers: { authorization: `Bearer ${managerToken}` }, payload: { status: 'inactive' } });
        expect(youthStatus.statusCode).toBe(200);
        expect(youthStatus.json().status).toBe('inactive');

        const employeeStatus = await app.inject({ method: 'PATCH', url: `/api/accounts/${manager.userId}/status`, headers: { authorization: `Bearer ${managerToken}` }, payload: { status: 'inactive' } });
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

      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, query: { search: filteredUser.email, roles: 'staff', statuses: 'active' } });

      expect(res.statusCode).toBe(200);
      expect(res.json().rows).toHaveLength(1);
      expect(res.json().rows[0]).toMatchObject({ id: filteredUser.userId, role: 'staff', status: 'active' });

      await deleteTestUser(filteredUser.userId);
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
      const tag = `staff-scope-${Date.now()}`;
      const staffUser = await seedTestUser({ email: `${tag}-staff@test.local`, role: 'staff' });
      const youthUser = await seedTestUser({ email: `${tag}-youth@test.local`, role: 'youth' });
      const staffToken = generateToken(staffUser.userId, 'staff', staffUser.email);

      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${staffToken}` }, query: { search: tag } });
      expect(res.statusCode).toBe(200);
      expect(res.json().rows).toEqual([expect.objectContaining({ id: youthUser.userId, role: 'youth' })]);

      await deleteTestUser(staffUser.userId);
      await deleteTestUser(youthUser.userId);
    });

    it('should never let a requested role broaden the staff account scope', async () => {
      const staffUser = await seedTestUser({ email: `scoped-staff-${Date.now()}@test.local`, role: 'staff' });
      const staffToken = generateToken(staffUser.userId, 'staff', staffUser.email);

      const res = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${staffToken}` }, query: { roles: 'admin,staff' } });

      expect(res.statusCode).toBe(200);
      expect(res.json().rows).toEqual([]);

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
      if (!program) throw new Error('Drop In program missing');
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
    const lastName = `Update${Date.now().toString().replace(/[0-9]/g, digit => String.fromCharCode(97 + Number(digit)))}`;
    let testStaffId: string;

    beforeAll(async () => {
      // Create a staff user to update
      const uniqueEmail = `update-staff-${Date.now()}@test.local`;
      const res = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: {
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

    it('should update an admin account with explicit program assignments', async () => {
      const [program] = await sql<{ id: string }[]>`
        SELECT id FROM programs WHERE enrollment_required = TRUE ORDER BY title LIMIT 1
      `;
      if (!program) throw new Error('Enrollment program missing');
      const res = await app.inject({ method: 'PUT', url: `/api/accounts/${testStaffId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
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
      const before = await app.inject({ method: 'GET', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, query: { search: lastName } });
      const account = before.json().rows.find((candidate: { id: string }) => candidate.id === testStaffId);

      const res = await app.inject({ method: 'PUT', url: `/api/accounts/${testStaffId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: {
          firstName: 'Updated Again',
          lastName,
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

    describe('assignments and mail', () => {
      afterEach(() => vi.restoreAllMocks());

      it('replaces a staff account program assignment with another', async () => {
        const [first, second] = await sql<{ id: string }[]>`
          SELECT id FROM programs WHERE enrollment_required = TRUE ORDER BY title LIMIT 2
        `;
        if (!first || !second) throw new Error('Expected two enrollment programs');
        const payload = { firstName: 'Reassigned', lastName: 'Staff', email: `reassigned-${Date.now()}@test.local`, role: 'staff' };
        const created = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...payload, programIds: [first.id] } });
        const accountId = created.json().id;
        try {
          const updated = await app.inject({ method: 'PUT', url: `/api/accounts/${accountId}`, headers: { authorization: `Bearer ${adminToken}` }, payload: { ...payload, programIds: [second.id] } });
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

      expect(deleteRes.statusCode).toBe(204);
      expect(deleteRes.body).toBe('');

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
  // PATCH /api/accounts/:id/status  (set login access for real accounts)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('PATCH /api/accounts/:id/status', () => {
    const setStatus = (id: string, payload: object, token = adminToken) => app.inject({
      method: 'PATCH',
      url: `/api/accounts/${id}/status`,
      headers: { authorization: `Bearer ${token}` },
      payload,
    });

    it('should require authentication', async () => {
      const res = await app.inject({ method: 'PATCH', url: '/api/accounts/00000000-0000-0000-0000-000000000000/status', payload: { status: 'inactive' } });
      expect(res.statusCode).toBe(401);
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

    it('should reject a missing or invited status', async () => {
      const staff = await seedTestUser({ email: `status-body-${Date.now()}@test.local`, role: 'staff' });

      try {
        expect((await setStatus(staff.userId, {})).statusCode).toBe(400);
        expect((await setStatus(staff.userId, { status: 'invited' })).statusCode).toBe(400);
      } finally {
        await deleteTestUser(staff.userId);
      }
    });

    it('should reject a status change on a pending-invite user', async () => {
      const uniqueEmail = `patch-invite-${Date.now()}@test.local`;
      const createRes = await app.inject({ method: 'POST', url: '/api/accounts', headers: { authorization: `Bearer ${adminToken}` }, payload: { firstName: 'Pending', lastName: 'User', email: uniqueEmail, role: 'staff' } });
      const staffId = createRes.json().id;

      try {
        const res = await setStatus(staffId, { status: 'active' });
        expect(res.statusCode).toBe(409);
        expect(res.json().error).toMatch(/pending invite/i);
      } finally {
        await app.inject({ method: 'DELETE', url: `/api/accounts/${staffId}`, headers: { authorization: `Bearer ${adminToken}` } });
      }
    });

    it('should return 404 for an unknown account', async () => {
      const res = await setStatus('00000000-0000-0000-0000-000000000000', { status: 'inactive' });
      expect(res.statusCode).toBe(404);
    });

    it('should reject unauthorized staff from changing an employee status', async () => {
      const targetUser = await seedTestUser({ email: `patch-target-${Date.now()}@test.local`, role: 'staff' });
      const staffUser = await seedTestUser({ email: `patch-user-${Date.now()}@test.local`, role: 'staff' });
      const staffToken = generateToken(staffUser.userId, 'staff', staffUser.email);

      try {
        const res = await setStatus(targetUser.userId, { status: 'inactive' }, staffToken);
        expect(res.statusCode).toBe(403);
      } finally {
        await deleteTestUser(targetUser.userId);
        await deleteTestUser(staffUser.userId);
      }
    });
  });
});
