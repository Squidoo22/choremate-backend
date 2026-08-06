import { ExecutionContext, createParamDecorator } from '@nestjs/common';
import type { Request } from 'express';

import type { AuthenticatedUser } from '../types/authenticated-user.type';

/**
 * Injects the user resolved by JwtStrategy.validate().
 * `@CurrentUser('id')` narrows it to a single property.
 */
export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<Request & { user: AuthenticatedUser }>();
    return data ? request.user?.[data] : request.user;
  },
);
