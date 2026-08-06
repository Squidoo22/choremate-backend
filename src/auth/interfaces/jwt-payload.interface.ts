export interface JwtPayload {
  /** User id. */
  sub: string;
  email: string;
  iat: number;
  exp: number;
  iss?: string;
  aud?: string;
}

/** Contextual metadata stored alongside a refresh token for auditability. */
export interface RequestContext {
  userAgent?: string;
  ip?: string;
}

export interface GoogleProfilePayload {
  googleId: string;
  email: string;
  emailVerified: boolean;
  name: string;
  avatarUrl?: string;
}
