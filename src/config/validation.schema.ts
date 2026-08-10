import * as Joi from 'joi';

/**
 * Validated at startup so misconfiguration fails fast instead of at first request.
 */
export const validationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().default(4000),
  API_PREFIX: Joi.string().default('api'),

  DATABASE_URL: Joi.string()
    .uri({ scheme: [/postgres(ql)?/] })
    .required(),

  JWT_SECRET: Joi.string().min(32).required().messages({
    'string.min': 'JWT_SECRET must be at least 32 characters long',
  }),
  JWT_ACCESS_TTL: Joi.string().default('15m'),
  JWT_REFRESH_TTL_DAYS: Joi.number().min(1).max(365).default(30),
  JWT_ISSUER: Joi.string().default('choremate-api'),
  JWT_AUDIENCE: Joi.string().default('choremate-app'),

  CLIENT_URL: Joi.string().uri().default('http://localhost:5173'),
  CORS_ORIGINS: Joi.string().optional(),

  // Google sign-in is optional: without credentials those routes report 503.
  GOOGLE_CLIENT_ID: Joi.string().allow('').optional(),
  GOOGLE_CLIENT_SECRET: Joi.string().allow('').optional(),
  GOOGLE_CALLBACK_URL: Joi.string().uri().optional(),
  GOOGLE_SUCCESS_REDIRECT_URL: Joi.string().uri().optional(),
  GOOGLE_FAILURE_REDIRECT_URL: Joi.string().uri().optional(),

  THROTTLE_TTL_SECONDS: Joi.number().default(60),
  THROTTLE_LIMIT: Joi.number().default(120),
});
