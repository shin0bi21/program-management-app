import { access } from 'fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { buildApp } from '../../../../../app.ts';
import { deleteTestUser, seedTestUser, sql } from '../../../../../common/test/db.ts';
import { createTestSession } from '../../../../../common/test/fixtures/authFixtures.ts';
import { deleteUserPhoto, getUserPhotoFile } from '../services/accountPhoto.service.ts';

const app = buildApp();

describe('User profile photo API', () => {
  let userId: string;
  let userToken: string;
  let pngBuffer: Buffer;

  beforeAll(async () => {
    const user = await seedTestUser({ email: `photo-user-${Date.now()}@test.local`, role: 'youth' });
    userId = user.userId;
    userToken = await createTestSession(userId, []);
    pngBuffer = await sharp({
      create: { width: 8, height: 8, channels: 3, background: '#3366cc' },
    }).png().toBuffer();
  });

  afterAll(async () => {
    await deleteUserPhoto(userId).catch(() => {});
    await deleteTestUser(userId);
  });

  it('uploads, reads publicly by variant, replaces, and deletes a user photo', async () => {
    // Initially empty.
    const initial = await app.inject({
      method: 'GET',
      url: '/api/accounts/me/photo',
      cookies: { session: userToken },
    });
    expect(initial.statusCode).toBe(200);
    expect(initial.json()).toEqual({ photoUrl: null });

    // Upload first photo (no admin permission required for own photo).
    const first = multipartPayload(pngBuffer, 'avatar.png', 'image/png');
    const uploaded = await app.inject({
      method: 'PUT',
      url: '/api/accounts/me/photo',
      cookies: { session: userToken }, headers: first.headers,
      payload: first.payload,
    });
    expect(uploaded.statusCode).toBe(200);
    expect(uploaded.json().photoUrl).toMatch(new RegExp(`^/public/users/${userId}/photo/display\\?v=`));

    // Public variant route serves the cached image.
    for (const variant of ['display', 'mobile'] as const) {
      const response = await app.inject({ method: 'GET', url: `/api/public/users/${userId}/photo/${variant}` });
      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toBe('image/webp');
      await expect(access(await getUserPhotoFile(userId, variant))).resolves.toBeUndefined();
    }
    for (const variant of ['original', 'thumbnail']) {
      const response = await app.inject({ method: 'GET', url: `/api/public/users/${userId}/photo/${variant}` });
      expect(response.statusCode).toBe(400);
    }

    // Replacing removes the previous files row.
    const [beforeReplace] = await sql<{ photoFileId: string }[]>`SELECT photo_file_id FROM users WHERE id = ${userId}`;
    if (!beforeReplace) throw new Error('Expected user row before replacing photo');
    const second = multipartPayload(pngBuffer, 'avatar-2.png', 'image/png');
    const replaced = await app.inject({
      method: 'PUT',
      url: '/api/accounts/me/photo',
      cookies: { session: userToken }, headers: second.headers,
      payload: second.payload,
    });
    expect(replaced.statusCode).toBe(200);
    expect(replaced.json().photoUrl).not.toBe(uploaded.json().photoUrl);
    expect(await sql`SELECT id FROM files WHERE id = ${beforeReplace.photoFileId}`).toEqual([]);

    // Delete clears the photo and removes the files row.
    const [beforeDelete] = await sql<{ photoFileId: string }[]>`SELECT photo_file_id FROM users WHERE id = ${userId}`;
    if (!beforeDelete) throw new Error('Expected user row before deleting photo');
    const deleted = await app.inject({
      method: 'DELETE',
      url: '/api/accounts/me/photo',
      cookies: { session: userToken },
    });
    expect(deleted.statusCode).toBe(204);
    expect(await sql`SELECT id FROM files WHERE id = ${beforeDelete.photoFileId}`).toEqual([]);
    expect((await app.inject({ method: 'GET', url: `/api/public/users/${userId}/photo/display` })).statusCode).toBe(404);
  });
});

function multipartPayload(buffer: Buffer, filename: string, contentType: string) {
  const boundary = `----test-boundary-${Date.now()}`;
  const head = Buffer.from(
    `--${boundary}\r\n`
    + `Content-Disposition: form-data; name="file"; filename="${filename}"\r\n`
    + `Content-Type: ${contentType}\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.concat([head, buffer, tail]),
  };
}
