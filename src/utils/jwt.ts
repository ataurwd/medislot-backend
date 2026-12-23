import { CookieOptions, Response } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AuthTokenPayload } from '../types/user.types';

export const AUTH_COOKIE_NAME = 'medislot_token';

/** Creates a JWT that stores the user's id and role. */
export function signAuthToken(payload: AuthTokenPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

/** Checks the JWT signature/expiry and returns the stored payload. Throws if invalid. */
export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, env.JWT_SECRET) as AuthTokenPayload;
}

// httpOnly  -> JavaScript in the browser cannot read the cookie (protects against XSS)
// secure    -> only sent over HTTPS (needed in production)
// sameSite  -> 'none' in production so the cookie works on the deployed site
const isProd = env.NODE_ENV === 'production';
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: isProd ? 'none' : 'lax',
  path: '/',
};

/** Saves the JWT in a cookie (valid for 7 days). */
export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...cookieOptions,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

/** Removes the JWT cookie (logout). */
export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, cookieOptions);
}
