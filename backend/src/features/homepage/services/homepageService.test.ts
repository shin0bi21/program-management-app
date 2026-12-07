import { access } from 'fs/promises';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { NotFoundError } from '../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../common/types/auth.ts';
import type { UploadedFile } from '../../../common/services/uploadFileService.ts';
import { deleteTestProgramCycle, deleteTestUser, seedTestProgramCycle, seedTestUser, sql } from '../../../common/test/db.ts';
import {
  createHomepageImage,
  deleteHomepageImage,
  getHomepageImageFile,
  getManagedHomepage,
  getPublicHomepageImages,
  getPublicHomepagePrograms,
  reorderHomepageImages,
  submitPublicLead,
  updateHomepageImage,
} from './homepageService.ts';

describe('homepageService', () => {
  const leadLastName = `HomepageLead-${Date.now()}`;
  let pngFixture: Buffer;
  let staffId: string;
  let staffUser: AccessTokenPayload;
  let programId: string;
  let cycleId: string;
  let sessionIds: string[];
  let originalImageIds: string[];
  let uploadedImageId: string | undefined;

  beforeAll(async () => {
    pngFixture = await sharp({
      create: { width: 8, height: 8, channels: 3, background: '#cc3366' },
    }).png().toBuffer();

    const staff = await seedTestUser({ role: 'staff' });
    staffId = staff.userId;
    staffUser = {
      userId: staff.userId,
      role: 'staff',
      email: staff.email,
      permissions: ['read:homepage', 'write:homepage'],
      jti: 'homepage-service-test',
      tokenType: 'access',
      iat: 0,
      exp: 1,
    };

    const [program] = await sql<{ id: string }[]>`
      SELECT id FROM programs WHERE title = 'Soft Skills'
    `;
    programId = program.id;
    ({ cycleId } = await seedTestProgramCycle({
      programId,
      name: `Homepage Service ${Date.now()}`,
    }));

    const sessions = await sql<{ id: string; title: string }[]>`
      INSERT INTO program_sessions (program_id, cycle_id, title, date, start_time, end_time)
      SELECT
        ${programId}, ${cycleId},
        'Homepage Session ' || day_number,
        CURRENT_DATE + day_number, TIME '17:00', TIME '19:00'
      FROM generate_series(1, 4) AS day_number
      RETURNING id, title
    `;
    sessionIds = sessions
      .sort((first, second) => first.title.localeCompare(second.title))
      .map(session => session.id);

    originalImageIds = (await getPublicHomepageImages()).images.map(image => image.id);
  });

  afterEach(async () => {
    if (uploadedImageId) {
      await deleteHomepageImage(uploadedImageId).catch(() => {});
      uploadedImageId = undefined;
    }
    const currentIds = (await getPublicHomepageImages()).images.map(image => image.id);
    if (currentIds.length === originalImageIds.length && currentIds.some((id, index) => id !== originalImageIds[index])) {
      await reorderHomepageImages({ imageIds: originalImageIds }, staffUser);
    }
    await sql`DELETE FROM leads WHERE youth_last_name = ${leadLastName}`;
  });

  afterAll(async () => {
    await sql`DELETE FROM program_sessions WHERE program_id = ${programId} AND cycle_id = ${cycleId}`;
    await deleteTestProgramCycle(programId, cycleId);
    await deleteTestUser(staffId);
  });

  describe('Homepage images', () => {
    it('returns seeded hero images with responsive variant URLs', async () => {
      const { images } = await getPublicHomepageImages();

      expect(images).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            imageUrl: '/programming/adventure_bay-display.webp',
            mobileUrl: '/programming/adventure_bay-mobile.webp',
            thumbnailUrl: '/programming/adventure_bay-thumbnail.webp',
          }),
        ]),
      );
    });

    it('creates, updates, reorders, resolves variants for, and deletes a homepage image', async () => {
      const created = await createHomepageImage(
        { caption: 'Youth workshop.' },
        fakePngUpload(pngFixture),
        staffUser,
      );
      uploadedImageId = created.id;

      expect(created).toEqual({
        id: expect.any(String),
        altText: 'Youth workshop.',
        caption: 'Youth workshop.',
        displayOrder: expect.any(Number),
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
        imageUrl: `/public/homepage/images/${created.id}/display`,
        mobileUrl: `/public/homepage/images/${created.id}/mobile`,
        thumbnailUrl: `/public/homepage/images/${created.id}/thumbnail`,
      });
      expect((await getPublicHomepageImages()).images).toContainEqual(created);

      const updated = await updateHomepageImage(created.id, { caption: 'Youth workshop updated.' }, staffUser);
      expect(updated).toEqual({
        ...created,
        altText: 'Youth workshop updated.',
        caption: 'Youth workshop updated.',
        updatedAt: expect.any(Date),
      });
      expect((await getPublicHomepageImages()).images).toContainEqual(updated);
      expect((await getManagedHomepage()).images).toContainEqual(updated);

      const reversedIds = (await getPublicHomepageImages()).images.map(image => image.id).reverse();
      const reordered = await reorderHomepageImages({ imageIds: reversedIds }, staffUser);
      expect(reordered).toEqual({ imageIds: reversedIds });
      expect((await getPublicHomepageImages()).images[0].id).toBe(reversedIds[0]);

      for (const variant of ['original', 'thumbnail', 'mobile', 'display'] as const) {
        const filePath = await getHomepageImageFile(created.id, variant);
        await expect(access(filePath)).resolves.toBeUndefined();
      }

      await deleteHomepageImage(created.id);
      uploadedImageId = undefined;

      for (const variant of ['original', 'thumbnail', 'display'] as const) {
        await expect(getHomepageImageFile(created.id, variant)).rejects.toBeInstanceOf(NotFoundError);
      }
    });
  });

  describe('Public programs', () => {
    it('returns every youth program in age order with its next three upcoming sessions', async () => {
      const { programs } = await getPublicHomepagePrograms();
      const dbPrograms = await sql<{ id: string; title: string }[]>`
        SELECT id, title FROM programs
      `;
      const programIdsByName = new Map(dbPrograms.map(item => [item.title, item.id]));
      const expectedIds = ['Drop In', 'Soft Skills', 'Job Readiness'].map(name => programIdsByName.get(name));

      expect(programs.map(item => item.id)).toEqual(expectedIds);
      const softSkills = programs.find(item => item.id === programId);
      expect(softSkills).toEqual(expect.objectContaining({
        title: 'Soft Skills',
        enrollmentRequired: true,
        minAge: 12,
        maxAge: 15,
      }));
      expect(softSkills?.sessions.map(session => session.id)).toEqual(sessionIds.slice(0, 3));
      expect(programs).toEqual(expect.arrayContaining([
        expect.objectContaining({ title: 'Job Readiness', sessions: expect.any(Array) }),
      ]));

      const managed = await getManagedHomepage();
      expect(managed).not.toHaveProperty('programs');
    });
  });

  describe('Public lead submission', () => {
    it('persists a trimmed external lead with submitter role', async () => {
      await submitPublicLead({
        youthFirstName: '  Cohort  ',
        youthLastName: leadLastName,
        dateOfBirth: birthDateForAge(14),
        school: ' Test Secondary ',
        submittedByRole: 'parent',
        discoverySource: 'school',
        contactPhoneNumber: ' 416-555-0199 ',
        contactRelationship: 'parent',
        notes: ' Interested in learning more. ',
      });

      const rows = await sql<{
        origin: string;
        youthFirstName: string;
        youthLastName: string;
        school: string | null;
        contactPhoneNumber: string | null;
        contactRelationship: string | null;
        discoverySource: string | null;
        submittedByRole: string;
        dateOfBirth: string;
      }[]>`
        SELECT
          origin,
          youth_first_name AS "youthFirstName",
          youth_last_name AS "youthLastName",
          school,
          contact_phone_number AS "contactPhoneNumber",
          contact_relationship AS "contactRelationship",
          discovery_source AS "discoverySource",
          submitted_by_role AS "submittedByRole",
          date_of_birth
        FROM leads
        WHERE youth_last_name = ${leadLastName}
      `;

      expect(rows).toEqual([expect.objectContaining({
        origin: 'external',
        youthFirstName: 'Cohort',
        youthLastName: leadLastName,
        school: 'Test Secondary',
        contactPhoneNumber: '416-555-0199',
        contactRelationship: 'parent',
        discoverySource: 'school',
        submittedByRole: 'parent',
        dateOfBirth: birthDateForAge(14),
      })]);
    });

    it.each([11, 20])('accepts out-of-range age %i without rejecting submission', async age => {
      await expect(submitPublicLead({
        youthFirstName: 'Age',
        youthLastName: leadLastName,
        dateOfBirth: birthDateForAge(age),
        school: 'Test Secondary',
        submittedByRole: 'parent',
        discoverySource: 'online',
        contactPhoneNumber: '416-555-0199',
        contactRelationship: 'parent',
      })).resolves.toBeDefined();
    });
  });
});

function fakePngUpload(buffer: Buffer): UploadedFile {
  return { filename: 'workshop.png', mimetype: 'image/png', size: buffer.length, buffer };
}

function birthDateForAge(age: number): string {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  // January 1 stays valid in leap years and gives the requested age throughout the year.
  return `${Number(today.slice(0, 4)) - age}-01-01`;
}
