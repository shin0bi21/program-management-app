// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { uploadFormData } from './upload';

describe('uploadFormData', () => {
  it('attaches the file part alone when no metadata fields are supplied', () => {
    const file = new File(['photo'], 'avatar.png', { type: 'image/png' });
    const form = uploadFormData(file);

    expect(form.get('file')).toBe(file);
    expect([...form.keys()]).toEqual(['file']);
  });

  it('serializes strings, JSON-encodes arrays, and omits null or undefined fields', () => {
    const file = new File(['contents'], 'plan.pdf', { type: 'application/pdf' });
    const form = uploadFormData(file, {
      title: 'Session plan',
      description: null,
      notes: undefined,
      youthIds: ['youth-1', 'youth-2'],
    });

    expect(form.get('file')).toBe(file);
    expect(form.get('title')).toBe('Session plan');
    expect(form.get('youthIds')).toBe('["youth-1","youth-2"]');
    expect(form.has('description')).toBe(false);
    expect(form.has('notes')).toBe(false);
  });
});
