import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AttendanceGroup, AttendanceYouth } from '../../../../common/contracts/attendance.schemas.ts';
import type { ProgramCycleKey } from '../../../programming/programs/common/contracts/programCycle.schemas.ts';
import { buildApp } from '../../../../app.ts';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../../../../common/test/db.ts';
import { generateToken } from '../../../../common/test/fixtures/authFixtures.ts';
import { deleteTestYouth } from '../../../../common/test/fixtures/youthFixtures.ts';

const app = buildApp();

describe('Grouped attendance', () => {
  let adminId: string;
  let adminToken: string;
  let staffId: string;
  let staffToken: string;
  let youthId: string;
  let enrolledProgramId: string;
  let openProgramId: string;
  let enrolledCycle: ProgramCycleKey;
  let openCycle: ProgramCycleKey;
  let primarySessionId: string;
  const programIds: string[] = [];
  const cycles: ProgramCycleKey[] = [];
  const sessionIds: string[] = [];
  const noteIds: string[] = [];

  beforeAll(async () => {
    const admin = await seedTestUser({ role: 'admin' });
    adminId = admin.userId;
    adminToken = generateToken(adminId, 'admin');
    const staff = await seedTestUser({ role: 'staff' });
    staffId = staff.userId;
    staffToken = generateToken(staffId, 'staff');
    const youth = await seedTestUser({ role: 'youth' });
    youthId = youth.userId;
    await sql`INSERT INTO youth_profiles (user_id) VALUES (${youthId})`;

    const [dates] = await sql<{ startsOn: string; endsOn: string }[]>`
      SELECT (CURRENT_DATE - 30)::text AS starts_on,
        (CURRENT_DATE + 30)::text AS ends_on
    `;
    if (!dates) throw new Error('Failed to load fixture cycle dates');

    for (const enrollmentRequired of [true, false]) {
      const [program] = await sql<{ id: string }[]>`
        INSERT INTO programs (title, enrollment_required)
        VALUES (${`Attendance data ${enrollmentRequired} ${Date.now()}`}, ${enrollmentRequired})
        RETURNING id
      `;
      if (!program) throw new Error('Failed to seed attendance program');
      programIds.push(program.id);
      const cycle = await seedTestProgramCycle({ programId: program.id, ...dates });
      cycles.push(cycle);
      if (enrollmentRequired) {
        enrolledProgramId = program.id;
        enrolledCycle = cycle;
        await sql`
          INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
          VALUES (${program.id}, ${cycle.cycleId}, ${youthId}, ${dates.startsOn})
        `;
        await sql`INSERT INTO user_program_assignments (user_id, program_id) VALUES (${staffId}, ${program.id})`;
      } else {
        openProgramId = program.id;
        openCycle = cycle;
      }
      for (const status of enrollmentRequired ? ['present', 'late', 'absent'] : ['present']) {
        const [session] = await sql<{ id: string }[]>`
          INSERT INTO program_sessions (program_id, title, date, start_time, end_time)
          VALUES (${program.id}, ${`Summary fixture ${status}`}, CURRENT_DATE - 1, TIME '00:00', TIME '00:01')
          RETURNING id
        `;
        if (!session) throw new Error('Failed to seed attendance session');
        sessionIds.push(session.id);
        await sql`
          INSERT INTO attendance_records (session_id, youth_id, status)
          VALUES (${session.id}, ${youthId}, ${status})
        `;
      }
    }
    const [firstSession] = sessionIds;
    if (!firstSession) throw new Error('Expected seeded attendance session');
    primarySessionId = firstSession;
    const notes = await sql<{ id: string }[]>`
      INSERT INTO session_notes (session_id, category, details)
      VALUES
        (${primarySessionId}, 'achievement', 'Led the discussion'),
        (${primarySessionId}, 'general', 'Follow-up note')
      RETURNING id
    `;
    noteIds.push(...notes.map(note => note.id));
    for (const noteId of noteIds) {
      await sql`INSERT INTO session_note_has_youth (note_id, youth_id) VALUES (${noteId}, ${youthId})`;
    }
  });

  afterAll(async () => {
    await sql`DELETE FROM session_notes WHERE id = ANY(${sql.array(noteIds)}::uuid[])`;
    await sql`DELETE FROM attendance_records WHERE youth_id = ${youthId}`;
    await sql`DELETE FROM program_sessions WHERE id = ANY(${sql.array(sessionIds)}::uuid[])`;
    await sql`DELETE FROM program_enrollments WHERE youth_id = ${youthId}`;
    await sql`DELETE FROM user_program_assignments WHERE user_id = ${staffId}`;
    for (const cycle of cycles) await deleteTestProgramCycle(cycle.programId, cycle.cycleId);
    for (const id of programIds) await sql`DELETE FROM programs WHERE id = ${id}`;
    await deleteTestUser(youthId);
    await deleteTestUser(staffId);
    await deleteTestUser(adminId);
  });

  it('requires authentication and each read capability', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/youth/attendance', query: { youthIds: youthId } })).statusCode).toBe(401);
    for (const missing of ['read:youth_profiles', 'read:attendance', 'read:sessions']) {
      const permissions = ['read:youth_profiles', 'read:attendance', 'read:sessions'].filter(permission => permission !== missing);
      const token = generateToken(adminId, 'admin', undefined, permissions);
      const response = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${token}` }, query: { youthIds: youthId } });
      expect(response.statusCode).toBe(403);
    }
  });

  it('validates requested IDs and returns no records for unknown youth', async () => {
    for (const [id, status] of [['invalid', 400], ['00000000-0000-4000-8000-000000000000', 200]] as const) {
      const response = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: id } });
      expect(response.statusCode).toBe(status);
    }
  });

  it('accepts requested youth IDs in one batch and restricts their attendance to the selected session', async () => {
    const youth = await seedTestUser({ role: 'youth' });
    await sql`INSERT INTO youth_profiles (user_id) VALUES (${youth.userId})`;
    await sql`
      INSERT INTO attendance_records (session_id, youth_id, status)
      VALUES (${primarySessionId}, ${youth.userId}, 'late')
    `;
    try {
      const filters = { youthIds: `${youthId},${youth.userId}`, sessionId: primarySessionId };
      const response = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: filters });
      expect(response.statusCode).toBe(200);
      expect(response.json().groups).toHaveLength(1);
      expect(response.json().groups[0].youth).toHaveLength(2);
      for (const participant of response.json().groups[0].youth) {
        expect(participant.sessions).toEqual([expect.objectContaining({ id: primarySessionId })]);
      }
      const cohort = await app.inject({ method: 'GET', url: `/api/programs/${enrolledCycle.programId}/cycles/${enrolledCycle.cycleId}/attendance`, headers: { authorization: `Bearer ${adminToken}` }, query: filters });
      expect(cohort.json()).toEqual(response.json());
      const empty = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: '' } });
      expect(empty.json()).toEqual({ groups: [] });
      const malformed = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: youthId, sessionId: 'invalid' } });
      expect(malformed.statusCode).toBe(400);
    } finally {
      await sql`DELETE FROM attendance_records WHERE youth_id = ${youth.userId}`;
      await deleteTestUser(youth.userId);
    }
  });

  it('groups saved records and notes consistently for profile and cohort filters', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: youthId } });
    expect(response.statusCode).toBe(200);
    const groups: AttendanceGroup[] = response.json().groups;
    expect(groups).toHaveLength(2);
    for (const cycle of cycles) {
      const group = groups.find(item => item.programCycle.programId === cycle.programId)!;
      const filtered = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: youthId, ...cycle } });
      expect(filtered.statusCode).toBe(200);
      expect(filtered.json()).toEqual({ groups: [group] });
      const cohort = await app.inject({ method: 'GET', url: `/api/programs/${cycle.programId}/cycles/${cycle.cycleId}/attendance`, headers: { authorization: `Bearer ${adminToken}` } });
      expect(cohort.statusCode).toBe(200);
      expect(cohort.json().groups[0].youth.find((person: AttendanceYouth) => person.id === youthId)).toEqual(group.youth[0]);
    }
    const enrolled = groups.find(item => item.programCycle.enrollmentRequired)!;
    const enrolledYouth = enrolled.youth[0];
    if (!enrolledYouth) throw new Error('Expected enrolled youth summary');
    expect(enrolledYouth).toEqual(expect.objectContaining({ presentCount: 1, lateCount: 1, absentCount: 1 }));
    expect(enrolled.averageAttendance).toBe(66.7);
    const session = enrolledYouth.sessions.find(item => item.id === primarySessionId);
    if (!session) throw new Error('Expected primary session in attendance summary');
    expect(session.sessionNotes).toHaveLength(2);
    expect(session.sessionNotes.map(note => note.id).sort()).toEqual([...noteIds].sort());

    const scoped = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${staffToken}` }, query: { youthIds: youthId } });
    expect(scoped.json()).toEqual({ groups: [enrolled] });
  });

  it('validates filters and preserves explicit-target authorization and missing-assignment errors', async () => {
    const malformedFilters: Array<Record<string, string>> = [{ cycleId: 'invalid' }, { programId: 'invalid' }];
    for (const query of malformedFilters) {
      const response = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: youthId, ...query } });
      expect(response.statusCode).toBe(400);
    }
    const denied = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${staffToken}` }, query: { youthIds: youthId, ...openCycle } });
    expect(denied.statusCode).toBe(403);
    const missing = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${staffToken}` }, query: { youthIds: youthId, programId: enrolledCycle.programId, cycleId: '00000000-0000-4000-8000-000000000000' } });
    expect(missing.statusCode).toBe(404);
    const unmatched = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: youthId, cycleId: '00000000-0000-4000-8000-000000000000' } });
    expect(unmatched.json()).toEqual({ groups: [] });
  });

  it('filters a cycle across programs and keeps program/cycle selections on the same assignment', async () => {
    await sql`INSERT INTO program_cycle_assignments (program_id, cycle_id) VALUES (${openProgramId}, ${enrolledCycle.cycleId})`;
    const [session] = await sql<{ id: string }[]>`
      INSERT INTO program_sessions (program_id, title, date, start_time, end_time)
      VALUES (${openProgramId}, 'Shared cycle drop-in', CURRENT_DATE - 1, TIME '01:00', TIME '02:00') RETURNING id
    `;
    if (!session) throw new Error('Failed to seed shared cycle session');
    try {
      await sql`INSERT INTO attendance_records (session_id, youth_id, status) VALUES (${session.id}, ${youthId}, 'present')`;
      const response = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: youthId, cycleId: enrolledCycle.cycleId } });
      expect(response.json().groups).toHaveLength(2);
      expect(response.json().groups.map((group: { programCycle: { cycleId: string } }) => group.programCycle.cycleId))
        .toEqual([enrolledCycle.cycleId, enrolledCycle.cycleId]);
      const selected = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: youthId, programId: openProgramId } });
      expect(selected.json().groups).toHaveLength(1);
      expect(selected.json().groups[0].youth[0].sessions).toHaveLength(2);
      expect(selected.json().groups.every((group: { programCycle: { programId: string } }) => group.programCycle.programId === openProgramId)).toBe(true);
      const mismatched = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: youthId, programId: enrolledProgramId, cycleId: openCycle.cycleId } });
      expect(mismatched.statusCode).toBe(404);
    } finally {
      await sql`DELETE FROM attendance_records WHERE session_id = ${session.id}`;
      await sql`DELETE FROM program_sessions WHERE id = ${session.id}`;
      await sql`DELETE FROM program_cycle_assignments WHERE program_id = ${openProgramId} AND cycle_id = ${enrolledCycle.cycleId}`;
    }
  });

  it('does not manufacture attendance from enrollment or scheduled sessions', async () => {
    const youth = await seedTestUser({ role: 'youth' });
    await sql`INSERT INTO youth_profiles (user_id) VALUES (${youth.userId})`;
    try {
      await sql`
        INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
        VALUES (${enrolledProgramId}, ${enrolledCycle.cycleId}, ${youth.userId}, CURRENT_DATE - 30)
      `;
      const response = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: youth.userId } });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ groups: [] });
    } finally {
      await deleteTestYouth(youth.userId);
    }
  });

  it('returns today and cancelled marks without including them in completed counts', async () => {
    const sessions = await sql<{ id: string }[]>`
      INSERT INTO program_sessions (program_id, title, date, start_time, end_time, cancelled_at)
      VALUES
        (${enrolledProgramId}, 'Today', CURRENT_DATE, TIME '01:00', TIME '02:00', NULL),
        (${enrolledProgramId}, 'Cancelled', CURRENT_DATE - 1, TIME '01:00', TIME '02:00', NOW())
      RETURNING id
    `;
    const [todaySession, cancelledSession] = sessions;
    if (!todaySession || !cancelledSession) throw new Error('Failed to seed today and cancelled sessions');
    try {
      for (const session of sessions) {
        await sql`INSERT INTO attendance_records (session_id, youth_id, status) VALUES (${session.id}, ${youthId}, 'absent')`;
      }
      const response = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: youthId, ...enrolledCycle } });
      const participant = response.json().groups[0].youth[0];
      expect(participant).toEqual(expect.objectContaining({ presentCount: 1, lateCount: 1, absentCount: 1 }));
      expect(participant.sessions).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: todaySession.id, completed: false }),
        expect.objectContaining({ id: cancelledSession.id, cancelledAt: expect.any(String) }),
      ]));
    } finally {
      await sql`DELETE FROM attendance_records WHERE session_id = ANY(${sql.array(sessions.map(session => session.id))}::uuid[])`;
      await sql`DELETE FROM program_sessions WHERE id = ANY(${sql.array(sessions.map(session => session.id))}::uuid[])`;
    }
  });

  describe('Attendance replacement', () => {
    const baseYouth = { firstName: 'Jamie', lastName: 'Test', dateOfBirth: '2012-06-15' };
    let cycleId: string;
    let youthId: string;
    let otherYouthId: string;
    let firstSessionId: string;
    let secondSessionId: string;
    let openProgramId: string;
    let openCycleId: string;
    let openSessionId: string;

    beforeAll(async () => {
      const [dates] = await sql<{ startsOn: string; endsOn: string }[]>`
        SELECT (CURRENT_DATE - 30)::text AS starts_on, (CURRENT_DATE + 30)::text AS ends_on
      `;
      if (!dates) throw new Error('Failed to load fixture cycle dates');
      const [enrolledProgramId, openProgramIdFromList] = programIds;
      if (!enrolledProgramId || !openProgramIdFromList) throw new Error('Expected two seeded programs');
      ({ cycleId } = await seedTestProgramCycle({ programId: enrolledProgramId, ...dates }));
      const youth = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'Attendance' } });
      const otherYouth = await app.inject({ method: 'POST', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, payload: { ...baseYouth, firstName: 'OtherAttendance' } });
      youthId = youth.json().id;
      otherYouthId = otherYouth.json().id;

      await sql`
        INSERT INTO program_enrollments (program_id, cycle_id, youth_id, enrolled_on)
        VALUES
          (${enrolledProgramId}, ${cycleId}, ${youthId}, CURRENT_DATE - 30),
          (${enrolledProgramId}, ${cycleId}, ${otherYouthId}, CURRENT_DATE - 30)
      `;
      const sessions = await sql<{ id: string }[]>`
        INSERT INTO program_sessions (
          program_id, session_type, title, date, start_time, end_time
        )
        VALUES
          (${enrolledProgramId}, ${'Regular'}, ${`Youth Attendance A ${Date.now()}`}, (CURRENT_DATE - 2), TIME '17:00', TIME '18:00'),
          (${enrolledProgramId}, ${'Regular'}, ${`Youth Attendance B ${Date.now()}`}, (CURRENT_DATE - 1), TIME '17:00', TIME '18:00')
        RETURNING id
      `;
      const [first, second] = sessions.map(session => session.id);
      if (!first || !second) throw new Error('Expected two seeded sessions');
      firstSessionId = first;
      secondSessionId = second;

      openProgramId = openProgramIdFromList;
      ({ cycleId: openCycleId } = await seedTestProgramCycle({ programId: openProgramId, ...dates }));
      const [openSession] = await sql<{ id: string }[]>`
        INSERT INTO program_sessions (
          program_id, session_type, title, date, start_time, end_time
        )
        VALUES (${openProgramId}, ${'Regular'}, 'Open attendance', (CURRENT_DATE - 1), TIME '19:00', TIME '20:00')
        RETURNING id
      `;
      if (!openSession) throw new Error('Failed to seed open session');
      openSessionId = openSession.id;
    });

    beforeEach(async () => {
      await sql`DELETE FROM attendance_records WHERE youth_id IN (${youthId}, ${otherYouthId})`;
      await sql`
        INSERT INTO attendance_records (session_id, youth_id, status)
        VALUES
          (${firstSessionId}, ${youthId}, 'present'),
          (${firstSessionId}, ${otherYouthId}, 'present')
      `;
    });

    afterAll(async () => {
      await sql`DELETE FROM attendance_records WHERE youth_id IN (${youthId}, ${otherYouthId})`;
      await sql`DELETE FROM program_sessions WHERE id IN (${firstSessionId}, ${secondSessionId}, ${openSessionId})`;
      await deleteTestYouth(youthId);
      await deleteTestYouth(otherYouthId);
      await deleteTestProgramCycle(enrolledProgramId, cycleId);
      await deleteTestProgramCycle(openProgramId, openCycleId);
    });

    it('requires authentication and every attendance-save capability', async () => {
      const path = `/api/youth/${youthId}/programs/${enrolledProgramId}/cycles/${cycleId}/attendance`;
      expect((await app.inject({ method: 'PUT', url: path, payload: { records: [] } })).statusCode).toBe(401);
      const required = ['read:youth_profiles', 'write:attendance', 'read:sessions'];
      for (const missing of required) {
        const permissions = required.filter(permission => permission !== missing);
        const response = await app.inject({ method: 'PUT', url: path, headers: { authorization: `Bearer ${generateToken(adminId, 'admin', undefined, permissions)}` }, payload: { records: [] } });
        expect(response.statusCode).toBe(403);
      }
    });

    it('replaces one youth attendance without changing another youth', async () => {
      const [before] = await sql<{ id: string }[]>`
        SELECT id FROM attendance_records WHERE session_id = ${firstSessionId} AND youth_id = ${youthId}
      `;
      await sql`
        INSERT INTO attendance_records (session_id, youth_id, status)
        VALUES (${secondSessionId}, ${youthId}, 'present')
      `;
      const response = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}/programs/${enrolledProgramId}/cycles/${cycleId}/attendance`, headers: { authorization: `Bearer ${adminToken}` }, payload: { records: [
          { sessionId: firstSessionId, status: 'late', notes: 'Arrived after kickoff' },
          { sessionId: secondSessionId, status: null },
        ] } });

      expect(response.statusCode).toBe(200);
      expect(response.json().attendance.groups[0].youth[0].sessions).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: firstSessionId, status: 'late', notes: 'Arrived after kickoff' }),
      ]));
      const listedYouth = await app.inject({ method: 'GET', url: '/api/youth', headers: { authorization: `Bearer ${adminToken}` }, query: { programIds: enrolledProgramId, cycleIds: cycleId } });
      expect(response.json().updatedYouth).toEqual(listedYouth.json().rows.find((youth: { id: string }) => youth.id === youthId));
      const listedSessions = await app.inject({ method: 'GET', url: '/api/sessions', headers: { authorization: `Bearer ${adminToken}` } });
      expect(response.json().updatedSessions).toEqual(expect.arrayContaining([
        listedSessions.json().rows.find((session: { id: string }) => session.id === firstSessionId),
      ]));
      expect(response.json().updatedProgramCycle).toEqual(expect.objectContaining({ programId: enrolledProgramId, cycleId }));
      const readback = await app.inject({ method: 'GET', url: '/api/youth/attendance', headers: { authorization: `Bearer ${adminToken}` }, query: { youthIds: youthId, programId: enrolledProgramId, cycleId } });
      expect(response.json().attendance).toEqual(readback.json());
      const [after] = await sql<{ id: string }[]>`
        SELECT id FROM attendance_records WHERE session_id = ${firstSessionId} AND youth_id = ${youthId}
      `;
      expect(after).toEqual(before);
      expect(await sql`SELECT 1 FROM attendance_records WHERE session_id = ${secondSessionId} AND youth_id = ${youthId}`).toHaveLength(0);
      const otherAttendance = await sql<{ status: string }[]>`
        SELECT status FROM attendance_records
        WHERE session_id = ${firstSessionId} AND youth_id = ${otherYouthId}
      `;
      expect(otherAttendance).toEqual([{ status: 'present' }]);
    });

    it('rejects stale partial program attendance replacements', async () => {
      await sql`
        INSERT INTO attendance_records (session_id, youth_id, status)
        VALUES (${secondSessionId}, ${youthId}, 'present')
      `;
      const response = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}/programs/${enrolledProgramId}/cycles/${cycleId}/attendance`, headers: { authorization: `Bearer ${adminToken}` }, payload: { records: [{ sessionId: firstSessionId, status: 'absent' }] } });

      expect(response.statusCode).toBe(409);
    });

    it('limits open-program youth attendance to attended or unmarked', async () => {
      const rejected = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}/programs/${openProgramId}/cycles/${openCycleId}/attendance`, headers: { authorization: `Bearer ${adminToken}` }, payload: { records: [{ sessionId: openSessionId, status: 'late' }] } });
      expect(rejected.statusCode).toBe(409);

      const saved = await app.inject({ method: 'PUT', url: `/api/youth/${youthId}/programs/${openProgramId}/cycles/${openCycleId}/attendance`, headers: { authorization: `Bearer ${adminToken}` }, payload: { records: [{ sessionId: openSessionId, status: 'present' }] } });
      expect(saved.statusCode).toBe(200);
      expect(saved.json().attendance.groups[0].youth[0].sessions[0]).toEqual(expect.objectContaining({
        id: openSessionId,
        status: 'present',
      }));
    });
  });
});
