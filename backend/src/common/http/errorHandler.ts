import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { STATUS_CODES } from 'node:http';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import {
  classifyError,
  createValidationError,
  UNEXPECTED_ERROR_MESSAGE,
  errorDiagnostic,
} from '../errors.ts';
import type { ErrorResponse } from '../../contracts/common/errorResponse.schemas.ts';

const REQUEST_PARTS: Record<string, string> = { body: 'body', querystring: 'query', params: 'params' };

/**
 * Logs a request failure and sends its JSON error response unless the response was already sent.
 * Registered through `setErrorHandler`; route-schema Zod failures become 400 validation errors
 * whose fields keep the `body.`, `query.`, and `params.` prefixes.
 *
 * Logs 4xx failures as warnings and 5xx failures as errors. Outside development/test,
 * 503 responses use a safe retry message; other 5xx responses use the generic fallback.
 * Request logs contain an HTTP label, safe details, and a request-first source trace.
 *
 * @param error - The thrown Error, optionally carrying HTTP, framework, validation, or database metadata.
 * @param request - The failed request; its method and URL path identify the operation in logs.
 * @param reply - Reply receiving the status and JSON body.
 * @example app.setErrorHandler(handleError);
 */
export function handleError(error: FastifyError, request: FastifyRequest, reply: FastifyReply): void {
  // Classify the failure and resolve its HTTP status.
  const applicationError = classifyError(validationError(error) ?? error);
  const status = applicationError.statusCode;
  const isServerError = status >= 500;

  // Prepare and write the backend log.
  let logMessage = applicationError.message;
  if (status === 500 && (applicationError as Error) !== error) logMessage = UNEXPECTED_ERROR_MESSAGE;

  const { locations, metadata } = errorDiagnostic(applicationError);
  const logJson = JSON.stringify({
    error: STATUS_CODES[status],
    details: logMessage,
    trace: [`${request.method} ${request.url.split('?')[0]}`, ...locations],
    requestId: request.id,
    status,
    ...metadata,
  }, null, 2);
  if (isServerError || reply.sent) console.error(logJson);
  else console.warn(logJson);

  if (reply.sent) return;

  // Prepare the API response message for the frontend.
  const isDevelopmentOrTest = process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';
  let message = applicationError.message;
  if (isServerError && !isDevelopmentOrTest) {
    message = status === 503
      ? 'The server is temporarily unavailable. Please try again shortly.'
      : UNEXPECTED_ERROR_MESSAGE;
  }

  const body: ErrorResponse = { error: message, requestId: request.id, details: applicationError.details };
  reply.code(status).send(body);
}

/**
 * Converts route-schema Zod failures to the standard validation error with dotted request field paths.
 * @example validationError(bodyFailure)?.details // [{ field: 'body.email', message: 'Invalid email' }]
 */
function validationError(error: FastifyError) {
  if (!hasZodFastifySchemaValidationErrors(error)) return undefined;

  const part = REQUEST_PARTS[error.validationContext ?? 'body'] ?? 'body';
  return createValidationError(error.validation.map(issue => ({
    field: [part, ...issue.instancePath.split('/').filter(Boolean)].join('.'),
    message: issue.message ?? 'Invalid value',
  })));
}
