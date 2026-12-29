import { sql } from '../db.ts';

const TEST_IMAGE_STORAGE_KEY = 'homepage/test-image.png';

interface TestDefaults {
  programIds: string[];
  imageIds: string[];
}

export async function seedTestDefaults(): Promise<TestDefaults> {
  // These shared examples used to arrive through historical migrations. Keep
  // test data independent of the business records chosen for a fresh install.
  const programs = await sql<{ id: string }[]>`
    INSERT INTO programs (title, enrollment_required, min_age, max_age)
    VALUES
      ('Soft Skills', TRUE, 12, 15),
      ('Job Readiness', TRUE, 16, 19),
      ('Drop In', FALSE, NULL, NULL)
    ON CONFLICT (lower(title)) DO NOTHING
    RETURNING id
  `;

  await sql`
    INSERT INTO files (storage_key, filename, mime_type, file_size)
    VALUES (${TEST_IMAGE_STORAGE_KEY}, 'test-image.png', 'image/png', 1)
    ON CONFLICT (storage_key) DO NOTHING
  `;

  const images = await sql<{ id: string }[]>`
    INSERT INTO homepage_images (id, file_id, alt_text, caption, display_order)
    SELECT '00000000-0000-4000-8000-000000000100', file.id, 'Test youth group trip', 'Test homepage image', 0
    FROM files file
    WHERE file.storage_key = ${TEST_IMAGE_STORAGE_KEY}
    ON CONFLICT (id) DO NOTHING
    RETURNING id
  `;

  return {
    programIds: programs.map(program => program.id),
    imageIds: images.map(image => image.id),
  };
}

export async function deleteTestDefaults(fixtures: TestDefaults): Promise<void> {
  await sql`DELETE FROM homepage_images WHERE id = ANY(${sql.array(fixtures.imageIds)}::uuid[])`;
  await sql`DELETE FROM files WHERE storage_key = ${TEST_IMAGE_STORAGE_KEY}`;
  await sql`DELETE FROM programs WHERE id = ANY(${sql.array(fixtures.programIds)}::uuid[])`;
}
