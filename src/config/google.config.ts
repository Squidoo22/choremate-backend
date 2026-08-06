import { registerAs } from '@nestjs/config';

export const googleConfig = registerAs('google', () => ({
  clientId: process.env.GOOGLE_CLIENT_ID ?? '',
  clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
  callbackUrl:
    process.env.GOOGLE_CALLBACK_URL ?? 'http://localhost:4000/api/v1/auth/google/callback',
  // Where the browser lands after the server-side redirect flow completes.
  successRedirectUrl:
    process.env.GOOGLE_SUCCESS_REDIRECT_URL ?? 'http://localhost:5173/auth/callback',
  failureRedirectUrl: process.env.GOOGLE_FAILURE_REDIRECT_URL ?? 'http://localhost:5173/auth/error',
  enabled: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
}));
