import { z } from 'zod';
import { userRoleSchema } from '../../../common/contracts/access.schemas.ts';

/** A plain confirmation the auth routes send when nothing else is returned. */
export const messageSchema = z.object({ message: z.string() });

/** The signed-in account. */
const authUserSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
});

/** Who is signed in and their role, which decides what they can open. The session itself travels only in its cookie. */
export const authSessionSchema = z.object({
  user: authUserSchema,
  role: userRoleSchema,
});

export const currentSessionSchema = {
  response: { 200: authSessionSchema },
};

// Login
export const loginSchema = {
  body: z.object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    deviceFingerprint: z.string().optional(),
  }),
  // A trusted device signs in at once; any other device gets a verification challenge.
  response: {
    200: z.union([
      authSessionSchema,
      messageSchema.extend({ requiresVerification: z.literal(true), userId: z.string() }),
    ]),
  },
};

// Verify 2FA
export const verify2FASchema = {
  body: z.object({
    userId: z.string().uuid('Invalid user ID'),
    code: z.string().length(6, 'Code must be 6 digits').regex(/^\d{6}$/, 'Code must be numeric'),
    trustDevice: z.boolean().optional(),
    deviceFingerprint: z.string().optional(),
    deviceName: z.string().optional(),
  }),
  response: { 200: authSessionSchema },
};

export const logoutSchema = {
  response: { 200: messageSchema },
};

// Forgot Password
export const forgotPasswordSchema = {
  body: z.object({
    email: z.string().email('Invalid email address'),
  }),
  response: { 200: messageSchema },
};

// Reset Password
export const resetPasswordSchema = {
  body: z.object({
    token: z.string().min(1, 'Token is required'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  }),
  response: { 200: messageSchema },
};

export const resetPasswordFormSchema = resetPasswordSchema.body.extend({
  confirmPassword: resetPasswordSchema.body.shape.newPassword,
}).refine(data => data.newPassword === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

// Resend 2FA Code
export const resend2FASchema = {
  body: z.object({
    userId: z.string().uuid('Invalid user ID'),
  }),
  response: { 200: messageSchema },
};

export type AuthMessage = z.infer<typeof messageSchema>;
export type AuthUser = z.infer<typeof authUserSchema>;
export type AuthSession = z.infer<typeof authSessionSchema>;
export type LoginResponse = z.infer<typeof loginSchema.response[200]>;
