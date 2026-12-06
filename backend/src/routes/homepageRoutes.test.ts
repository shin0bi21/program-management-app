import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from '../../tests/shared/app';
import { deleteTestUser, seedTestUser, sql } from '../../tests/shared/db';
import { generateToken } from '../../tests/shared/tokenHelpers';

const app = createApp();

describe('Homepage & public HTTP boundary', () => {
  const leadLastName = `PublicRoute-${Date.now()}`;
  let pngFixture: Buffer;
  let staffId: string;
  let staffToken: string;
  let readOnlyToken: string;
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

    const youth = await seedTestUser({ role: 'youth' });
    youthId = youth.userId;
    youthToken = generateToken(youth.userId, 'youth', youth.email);
  });

  afterEach(async () => {
    if (uploadedImageId) {
      await request(app).delete(`/api/homepage/images/${uploadedImageId}`).set('Authorization', `Bearer ${staffToken}`);
      uploadedImageId = undefined;
    }
    await sql`DELETE FROM leads WHERE youth_last_name = ${leadLastName}`;
  });

  afterAll(async () => {
    await deleteTestUser(youthId);
    await deleteTestUser(staffId);
  });

  it('serves public homepage images and programs without authentication', async () => {
    const images = await request(app).get('/api/public/homepage/images');
    const programs = await request(app).get('/api/public/homepage/programs');

    expect(images.status).toBe(200);
    expect(Array.isArray(images.body.images)).toBe(true);
    expect(programs.status).toBe(200);
    expect(Array.isArray(programs.body.programs)).toBe(true);
  });

  it('enforces authentication and explicit read/write capabilities on managed routes', async () => {
    expect((await request(app).get('/api/homepage')).status).toBe(401);
    expect((await request(app).get('/api/homepage').set('Authorization', `Bearer ${youthToken}`)).status).toBe(403);

    const readAllowed = await request(app).get('/api/homepage').set('Authorization', `Bearer ${readOnlyToken}`);
    expect(readAllowed.status).toBe(200);
    expect(Array.isArray(readAllowed.body.images)).toBe(true);

    expect((await request(app).post('/api/homepage/images').set('Authorization', `Bearer ${readOnlyToken}`)).status).toBe(403);
  });

  it('wires multipart upload, variant headers, caption edit, and deletion with 404 cleanup', async () => {
    const created = await request(app)
      .post('/api/homepage/images')
      .set('Authorization', `Bearer ${staffToken}`)
      .field('caption', 'HTTP workshop.')
      .attach('file', pngFixture, { filename: 'workshop.png', contentType: 'image/png' });
    expect(created.status).toBe(201);
    uploadedImageId = created.body.id;

    const updated = await request(app)
      .put(`/api/homepage/images/${uploadedImageId}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ caption: 'HTTP workshop updated.' });
    expect(updated.status).toBe(200);
    expect(updated.body.caption).toBe('HTTP workshop updated.');

    const file = await request(app).get(`/api/public/homepage/images/${uploadedImageId}/file`);
    const thumbnail = await request(app).get(`/api/public/homepage/images/${uploadedImageId}/thumbnail`);
    const mobile = await request(app).get(`/api/public/homepage/images/${uploadedImageId}/mobile`);
    const display = await request(app).get(`/api/public/homepage/images/${uploadedImageId}/display`);

    expect(file.status).toBe(200);
    expect(thumbnail.status).toBe(200);
    expect(mobile.status).toBe(200);
    expect(display.status).toBe(200);
    expect(thumbnail.headers['content-type']).toBe('image/webp');
    expect(mobile.headers['content-type']).toBe('image/webp');
    expect(display.headers['content-type']).toBe('image/webp');
    expect(file.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(display.headers['cross-origin-resource-policy']).toBe('cross-origin');

    const deleted = await request(app)
      .delete(`/api/homepage/images/${uploadedImageId}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(deleted.status).toBe(200);
    uploadedImageId = undefined;

    const afterDelete = await request(app).get(`/api/public/homepage/images/${created.body.id}/file`);
    expect(afterDelete.status).toBe(404);
    expect(afterDelete.headers['cache-control']).toBeUndefined();
    expect((await request(app).get(`/api/public/homepage/images/${created.body.id}/thumbnail`)).status).toBe(404);
    expect((await request(app).get(`/api/public/homepage/images/${created.body.id}/display`)).status).toBe(404);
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

    const accepted = await request(app).post('/api/public/leads').send(base);
    expect(accepted.status).toBe(201);
    expect(accepted.body.message).toMatch(/submitted successfully/i);

    const missingContact = await request(app).post('/api/public/leads').send({
      youthFirstName: 'Partial',
      youthLastName: 'Contact',
      dateOfBirth: '2012-01-01',
      school: 'Test Secondary',
      discoverySource: 'online',
      submittedByRole: 'youth',
    });
    expect(missingContact.status).toBe(400);
    expect(missingContact.body.details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'body.contactPhoneNumber' }),
      expect.objectContaining({ field: 'body.contactRelationship' }),
    ]));

    const invalidRelationship = await request(app).post('/api/public/leads').send({
      ...base,
      contactRelationship: 'emergency',
    });
    expect(invalidRelationship.status).toBe(400);
    expect(invalidRelationship.body.details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'body.contactRelationship' }),
    ]));

    const unknownField = await request(app).post('/api/public/leads').send({ ...base, status: 'signed_up' });
    const tooLong = await request(app).post('/api/public/leads').send({ ...base, notes: 'x'.repeat(501) });
    expect(unknownField.status).toBe(400);
    expect(tooLong.status).toBe(400);
  });
});
