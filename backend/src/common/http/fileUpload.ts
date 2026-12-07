import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { BadRequestError, createValidationError, PayloadTooLargeError } from '../errors.ts';
import type { UploadedFile } from '../services/uploadFileService.ts';

const MAX_FILE_SIZE = 15 * 1024 * 1024;

/**
 * Reads the standard single-file upload (`file`, at most 15 MB) and validates its text fields.
 * A request without multipart content validates its JSON body instead and has no file.
 * Field failures are 400 validation errors on `body.<field>`; oversized files are 413.
 * @param request - Upload request; multipart parsing runs after route hooks have authorized it.
 * @param schema - Body schema for the text fields.
 * @returns The parsed fields and the uploaded file, when one was sent.
 * @example const { fields, file } = await readUpload(request, createHomepageImageBody);
 */
export async function readUpload<T extends z.ZodType>(
  request: FastifyRequest,
  schema: T,
): Promise<{ fields: z.infer<T>; file: UploadedFile | undefined }> {
  const { values, file } = request.isMultipart()
    ? await readParts(request)
    : { values: request.body ?? {}, file: undefined };

  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    throw createValidationError(parsed.error.issues.map(issue => ({
      field: ['body', ...issue.path.map(String)].join('.'),
      message: issue.message,
    })));
  }

  return { fields: parsed.data, file };
}

/**
 * Collects multipart text fields and buffers the single `file` part, translating parser limits.
 * @example await readParts(request) // { values: { caption: 'Workshop' }, file: { filename: 'a.png', ... } }
 */
async function readParts(request: FastifyRequest) {
  const values: Record<string, string> = {};
  let file: UploadedFile | undefined;

  try {
    for await (const part of request.parts({ limits: { fileSize: MAX_FILE_SIZE, files: 1 } })) {
      if (part.type === 'field') {
        values[part.fieldname] = String(part.value);
      } else if (part.fieldname === 'file') {
        const buffer = await part.toBuffer();
        file = { filename: part.filename, mimetype: part.mimetype, size: buffer.length, buffer };
      } else {
        throw new BadRequestError('Unable to process file upload');
      }
    }
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    if (code === 'FST_REQ_FILE_TOO_LARGE') throw new PayloadTooLargeError('File must be 15 MB or smaller');
    if (typeof code === 'string' && code.startsWith('FST_')) throw new BadRequestError('Unable to process file upload');
    throw error;
  }

  return { values, file };
}
