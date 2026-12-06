import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGoogleAuth } from '../../integrations/google/auth';
import { getSheetsClient, resetSheetsClient } from '../../integrations/google/sheets/client';

vi.mock('googleapis', () => ({
  google: { auth: { GoogleAuth: vi.fn() }, sheets: vi.fn(() => ({ spreadsheets: {} })) },
}));

const previousNodeEnv = process.env.NODE_ENV;
const previousDisableOutbound = process.env.DISABLE_OUTBOUND;
const previousCredentials = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;

describe('local integration isolation', () => {
  afterEach(() => {
    resetSheetsClient();
    process.env.NODE_ENV = previousNodeEnv;
    if (previousDisableOutbound === undefined) delete process.env.DISABLE_OUTBOUND;
    else process.env.DISABLE_OUTBOUND = previousDisableOutbound;
    if (previousCredentials === undefined) delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    else process.env.GOOGLE_SERVICE_ACCOUNT_JSON = previousCredentials;
  });

  it('blocks outbound Google auth before reading credentials', () => {
    process.env.NODE_ENV = 'development';
    process.env.DISABLE_OUTBOUND = 'true';
    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    expect(() => createGoogleAuth(['https://www.googleapis.com/auth/spreadsheets'])).toThrow(
      'Outbound integrations are disabled'
    );
  });

  it('blocks outbound Sheets access before reading credentials', () => {
    process.env.NODE_ENV = 'development';
    process.env.DISABLE_OUTBOUND = 'true';
    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    expect(() => getSheetsClient()).toThrow('Outbound integrations are disabled');
  });

  it('rejects missing or invalid Google service account credentials', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.DISABLE_OUTBOUND;

    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    expect(() => createGoogleAuth(['https://www.googleapis.com/auth/spreadsheets'])).toThrow(
      'GOOGLE_SERVICE_ACCOUNT_JSON is not set'
    );

    process.env.GOOGLE_SERVICE_ACCOUNT_JSON = 'not-valid-base64-json';
    expect(() => createGoogleAuth(['https://www.googleapis.com/auth/spreadsheets'])).toThrow(
      'GOOGLE_SERVICE_ACCOUNT_JSON could not be decoded'
    );
  });
});
