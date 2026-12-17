import type { ErrorResponse } from '../../../backend/src/contracts/common/errorResponse.schemas';

/** A failed API response, carrying the error contract's details and request ID. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: ErrorResponse['details'],
    public readonly requestId?: ErrorResponse['requestId'],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Signals that the request never reached the server or got no response. */
export class NetworkError extends Error {
  constructor(message = 'Unable to connect to the server. Please check your connection and try again.') {
    super(message);
    this.name = 'NetworkError';
  }
}

/** Signals that the server did not answer within the request timeout. */
export class RequestTimeoutError extends NetworkError {
  constructor(timeoutMs: number) {
    super(`The request timed out after ${timeoutMs / 1000}s. The server may be unavailable.`);
    this.name = 'RequestTimeoutError';
  }
}

/**
 * Extracts a displayable message from an unknown thrown value.
 * @param error - Error, message-bearing object, string, or any other thrown value.
 * @param fallback - Message used when no text can be found.
 * @example getErrorMessage(new Error('Offline')) // 'Offline'
 * @example getErrorMessage(42) // 'An error occurred'
 */
export function getErrorMessage(error: unknown, fallback = 'An error occurred') {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message);
  }
  if (typeof error === 'string') return error;
  return fallback;
}
