import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { buildApp } from '../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../common/test/db.ts';
import { generateToken } from '../../../../common/test/fixtures/authFixtures.ts';

const app = buildApp();

describe('Homepage & public HTTP boundary', () => {
  const leadLastName = `PublicRoute-${Date.now()}`;
  let pngFixture: Buffer;
  let staffId: string;
  let staffToken: string;
  let readOnlyToken: string;
  let writeOnlyToken: string;
  let youthId: string;
  let youthToken: string;
  let uploadedImageId: string | undefined;

  beforeAll(async () => {
    pngFixture = await sharp({
      create: { width: 8, height: 8, channels: 3, background: '#cc3366' },
    }).png().toBuffer();

    const staff = await seedTestUser({ role: 'staff' });
    staffId = staff.userId;
    staffToken = generateToken(staff.userId, 'staff', staff.email);
    readOnlyToken = generateToken(staff.userId, 'staff', staff.email, ['read:homepage']);
    writeOnlyToken = generateToken(staff.userId, 'staff', staff.email, ['write:homepage']);

    const youth = await seedTestUser({ role: 'youth' });
    youthId = youth.userId;
    youthToken = generateToken(youth.userId, 'youth', youth.email);
  });

  afterEach(async () => {
    if (uploadedImageId) {
      await app.inject({ method: 'DELETE', url: `/api/homepage/images/${uploadedImageId}`, headers: { authorization: `Bearer ${staffToken}` } });
      uploadedImageId = undefined;
    }
    await sql`DELETE FROM leads WHERE youth_last_name = ${leadLastName}`;
  });

  afterAll(async () => {
    await deleteTestUser(youthId);
    await deleteTestUser(staffId);
  });

  it('serves public homepage images and programs without authentication', async () => {
    const images = await app.inject({ method: 'GET', url: '/api/public/homepage/images' });
    const programs = await app.inject({ method: 'GET', url: '/api/public/homepage/programs' });

    expect(images.statusCode).toBe(200);
    expect(Array.isArray(images.json().images)).toBe(true);
    expect(programs.statusCode).toBe(200);
    expect(Array.isArray(programs.json().programs)).toBe(true);
  });

  it('enforces authentication and explicit read/write capabilities on managed routes', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/homepage' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/homepage', headers: { authorization: `Bearer ${youthToken}` } })).statusCode).toBe(403);

    const readAllowed = await app.inject({ method: 'GET', url: '/api/homepage', headers: { authorization: `Bearer ${readOnlyToken}` } });
    expect(readAllowed.statusCode).toBe(200);
    expect(Array.isArray(readAllowed.json().images)).toBe(true);

    expect((await app.inject({ method: 'POST', url: '/api/homepage/images', headers: { authorization: `Bearer ${readOnlyToken}` } })).statusCode).toBe(403);

    // Writes need only write:homepage, so this request reaches the unknown-image check.
    const writeWithoutRead = await app.inject({
      method: 'PUT',
      url: '/api/homepage/images/00000000-0000-0000-0000-000000000000',
      headers: { authorization: `Bearer ${writeOnlyToken}` },
      payload: { caption: 'Unknown image.' },
    });
    expect(writeWithoutRead.statusCode).toBe(404);
  });

  it('wires multipart upload, variant headers, caption edit, and deletion with 404 cleanup', async () => {
    const upload = new FormData();
    upload.append('caption', 'HTTP workshop.');
    upload.append('file', new Blob([pngFixture], { type: 'image/png' }), 'workshop.png');
    const created = await app.inject({ method: 'POST', url: '/api/homepage/images', headers: { authorization: `Bearer ${staffToken}` }, payload: upload });
    expect(created.statusCode).toBe(201);
    uploadedImageId = created.json().id;

    const updated = await app.inject({ method: 'PUT', url: `/api/homepage/images/${uploadedImageId}`, headers: { authorization: `Bearer ${staffToken}` }, payload: { caption: 'HTTP workshop updated.' } });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().caption).toBe('HTTP workshop updated.');

    const file = await app.inject({ method: 'GET', url: `/api/public/homepage/images/${uploadedImageId}/file` });
    const thumbnail = await app.inject({ method: 'GET', url: `/api/public/homepage/images/${uploadedImageId}/thumbnail` });
    const mobile = await app.inject({ method: 'GET', url: `/api/public/homepage/images/${uploadedImageId}/mobile` });
    const display = await app.inject({ method: 'GET', url: `/api/public/homepage/images/${uploadedImageId}/display` });

    expect(file.statusCode).toBe(200);
    expect(thumbnail.statusCode).toBe(200);
    expect(mobile.statusCode).toBe(200);
    expect(display.statusCode).toBe(200);
    expect(thumbnail.headers['content-type']).toBe('image/webp');
    expect(mobile.headers['content-type']).toBe('image/webp');
    expect(display.headers['content-type']).toBe('image/webp');
    expect(file.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(display.headers['cross-origin-resource-policy']).toBe('cross-origin');

    const deleted = await app.inject({ method: 'DELETE', url: `/api/homepage/images/${uploadedImageId}`, headers: { authorization: `Bearer ${staffToken}` } });
    expect(deleted.statusCode).toBe(204);
    expect(deleted.body).toBe('');
    uploadedImageId = undefined;

    const afterDelete = await app.inject({ method: 'GET', url: `/api/public/homepage/images/${created.json().id}/file` });
    expect(afterDelete.statusCode).toBe(404);
    expect(afterDelete.headers['cache-control']).toBeUndefined();
    expect((await app.inject({ method: 'GET', url: `/api/public/homepage/images/${created.json().id}/thumbnail` })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/api/public/homepage/images/${created.json().id}/display` })).statusCode).toBe(404);
  });

  it('accepts valid anonymous lead submissions and rejects invalid payloads at the HTTP boundary', async () => {
    const base = {
      youthFirstName: 'Public',
      youthLastName: leadLastName,
      dateOfBirth: '2012-01-01',
      school: 'Test Secondary',
      submittedByRole: 'parent',
      discoverySource: 'online',
      contactPhoneNumber: '416-555-0199',
      contactRelationship: 'parent',
    };

    const accepted = await app.inject({ method: 'POST', url: '/api/public/leads', payload: base });
    expect(accepted.statusCode).toBe(201);
    expect(accepted.json().message).toMatch(/submitted successfully/i);

    const missingContact = await app.inject({ method: 'POST', url: '/api/public/leads', payload: {
      youthFirstName: 'Partial',
      youthLastName: 'Contact',
      dateOfBirth: '2012-01-01',
      school: 'Test Secondary',
      discoverySource: 'online',
      submittedByRole: 'youth',
    } });
    expect(missingContact.statusCode).toBe(400);
    expect(missingContact.json().details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'body.contactPhoneNumber' }),
      expect.objectContaining({ field: 'body.contactRelationship' }),
    ]));

    const invalidRelationship = await app.inject({ method: 'POST', url: '/api/public/leads', payload: {
      ...base,
      contactRelationship: 'emergency',
    } });
    expect(invalidRelationship.statusCode).toBe(400);
    expect(invalidRelationship.json().details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'body.contactRelationship' }),
    ]));

    const unknownField = await app.inject({ method: 'POST', url: '/api/public/leads', payload: { ...base, status: 'signed_up' } });
    const tooLong = await app.inject({ method: 'POST', url: '/api/public/leads', payload: { ...base, notes: 'x'.repeat(501) } });
    expect(unknownField.statusCode).toBe(400);
    expect(tooLong.statusCode).toBe(400);
  });
});
