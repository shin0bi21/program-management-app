import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendEmail } from './emailService.ts';

const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn() }));
const { createTransport } = vi.hoisted(() => ({ createTransport: vi.fn() }));
vi.mock('nodemailer', () => ({ default: { createTransport } }));

describe('outbound email delivery', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    createTransport.mockReset();
    sendMail.mockReset();
  });

  it('does not send email for a local snapshot environment', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('DISABLE_OUTBOUND', 'true');
    await sendEmail('person@example.test', 'Subject', '<p>Private</p>');
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('preserves production email delivery', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DISABLE_OUTBOUND', 'true');
    vi.stubEnv('EMAIL_HOST', 'smtp.example.test');
    vi.stubEnv('EMAIL_USER', 'smtp-user');
    vi.stubEnv('EMAIL_PASS', 'secret');
    vi.stubEnv('EMAIL_FROM', 'Be Original <mailer@example.test>');
    createTransport.mockReturnValue({ sendMail });
    await sendEmail('person@example.test', 'Subject', '<p>Private</p>');
    expect(createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.test',
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: 'smtp-user', pass: 'secret' },
    });
    expect(sendMail).toHaveBeenCalledWith({
      from: 'Be Original <mailer@example.test>',
      to: 'person@example.test',
      subject: 'Subject',
      html: '<p>Private</p>',
    });
  });
});
