import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendEmail } from './emailService.ts';

const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail }) } }));

const previousNodeEnv = process.env.NODE_ENV;
const previousDisableOutbound = process.env.DISABLE_OUTBOUND;
const previousEmailUser = process.env.EMAIL_USER;
const previousEmailPass = process.env.EMAIL_PASS;
const previousEmailFrom = process.env.EMAIL_FROM;

describe('local outbound email isolation', () => {
  afterEach(() => {
    process.env.NODE_ENV = previousNodeEnv;
    if (previousDisableOutbound === undefined) delete process.env.DISABLE_OUTBOUND;
    else process.env.DISABLE_OUTBOUND = previousDisableOutbound;
    if (previousEmailUser === undefined) delete process.env.EMAIL_USER;
    else process.env.EMAIL_USER = previousEmailUser;
    if (previousEmailPass === undefined) delete process.env.EMAIL_PASS;
    else process.env.EMAIL_PASS = previousEmailPass;
    if (previousEmailFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = previousEmailFrom;
    sendMail.mockReset();
  });

  it('does not send email for a local snapshot environment', async () => {
    process.env.NODE_ENV = 'development';
    process.env.DISABLE_OUTBOUND = 'true';
    await sendEmail('person@example.test', 'Subject', '<p>Private</p>');
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('preserves production email delivery', async () => {
    process.env.NODE_ENV = 'production';
    process.env.DISABLE_OUTBOUND = 'true';
    process.env.EMAIL_USER = 'mailer@example.test';
    process.env.EMAIL_PASS = 'secret';
    process.env.EMAIL_FROM = 'Be Original <mailer@example.test>';
    await sendEmail('person@example.test', 'Subject', '<p>Private</p>');
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});
