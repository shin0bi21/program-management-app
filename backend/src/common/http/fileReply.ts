import type { FastifyReply } from 'fastify';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NotFoundError } from '../errors.ts';

const IMAGE_TYPES: Record<string, string> = {
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

/**
 * Sends a stored file's bytes; a file missing from storage is 404 without the success headers.
 * @param reply - Reply receiving the file.
 * @param filePath - Absolute storage path resolved by the owning service.
 * @param options - Content type (defaults from the image extension), optional download filename,
 * and headers applied only once the file has been read.
 * @example await sendStoredFile(reply, '/uploads/a.webp') // image/webp body
 * @example await sendStoredFile(reply, file.path, { type: 'application/pdf', download: 'Notes.pdf' })
 */
export async function sendStoredFile(
  reply: FastifyReply,
  filePath: string,
  options: { type?: string; download?: string; headers?: Record<string, string> } = {},
): Promise<FastifyReply> {
  let contents: Buffer;
  try {
    contents = await readFile(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new NotFoundError('File not found');
    throw error;
  }

  const type = options.type ?? IMAGE_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
  reply.type(type);
  if (options.headers) reply.headers(options.headers);
  if (options.download) reply.header('Content-Disposition', contentDisposition('attachment', options.download));
  return reply.send(contents);
}

/**
 * Builds a Content-Disposition value with an ASCII fallback and the UTF-8 filename.
 * @param emptyFallback - ASCII name used when the filename has no ASCII characters.
 * @example contentDisposition('inline', 'Café.pdf') // inline; filename="Cafe.pdf"; filename*=UTF-8''Caf%C3%A9.pdf
 */
export function contentDisposition(kind: 'attachment' | 'inline', filename: string, emptyFallback = 'download'): string {
  const fallback = filename.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '-') || emptyFallback;
  return `${kind}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}
