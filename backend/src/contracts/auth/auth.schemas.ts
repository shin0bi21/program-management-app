import { z } from 'zod';

// Login
export const loginSchema = {
  body: z.object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    deviceFingerprint: z.string().optional(),
  }),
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
};

// Forgot Password
export const forgotPasswordSchema = {
  body: z.object({
    email: z.string().email('Invalid email address'),
  }),
};

// Reset Password
export const resetPasswordSchema = {
  body: z.object({
    token: z.string().min(1, 'Token is required'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  }),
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
};
