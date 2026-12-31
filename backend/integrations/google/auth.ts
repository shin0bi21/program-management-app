import { google } from 'googleapis';

type GoogleAuthClient = InstanceType<typeof google.auth.GoogleAuth>;

/**
 * Creates an authenticated Google service-account auth client for the requested API scopes.
 *
 * Throws when outbound integrations are disabled locally, when GOOGLE_SERVICE_ACCOUNT_JSON
 * is missing, or when the base64-encoded service account key cannot be decoded.
 *
 * Used by backend/integrations/google tooling; not part of the live API server.
 * @param scopes - Google OAuth scopes required by the calling integration (e.g. Sheets, Gmail).
 * @returns A configured GoogleAuth instance scoped to the requested Google APIs.
 * @example const auth = createGoogleAuth(['https://www.googleapis.com/auth/spreadsheets']);
 */
export function createGoogleAuth(scopes: string[]): GoogleAuthClient {
  assertOutboundAllowed();
  const credentials = readServiceAccountCredentials();

  return new google.auth.GoogleAuth({
    credentials,
    scopes,
  });
}

/**
 * Blocks outbound Google API calls in non-production environments when DISABLE_OUTBOUND is enabled.
 * @returns Nothing; throws if outbound integrations are disabled.
 * @example assertOutboundAllowed();
 */
export function assertOutboundAllowed(): void {
  if (process.env.NODE_ENV !== 'production' && process.env.DISABLE_OUTBOUND === 'true') {
    throw new Error('Outbound integrations are disabled for this local environment');
  }
}

/**
 * Decodes the base64-encoded Google service account JSON from GOOGLE_SERVICE_ACCOUNT_JSON.
 * @returns Parsed service account credentials object.
 * @throws Error when the environment variable is unset or cannot be decoded as JSON.
 * @example const credentials = readServiceAccountCredentials();
 */
function readServiceAccountCredentials(): object {
  const encoded = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!encoded) {
    throw new Error(
      'GOOGLE_SERVICE_ACCOUNT_JSON is not set. ' +
      'Base64-encode a Google Cloud service account JSON key and add it to the root .env.'
    );
  }

  try {
    return JSON.parse(Buffer.from(encoded, 'base64').toString('utf-8')) as object;
  } catch (error) {
    throw new Error(
      'GOOGLE_SERVICE_ACCOUNT_JSON could not be decoded. ' +
      'Ensure it is a valid base64-encoded service account JSON key.',
      { cause: error }
    );
  }
}
