import { Injectable } from '@nestjs/common';
import { AuthProvider, Prisma, User } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';

/**
 * All user persistence lives here so services stay free of query details
 * and can be unit-tested against a mocked repository.
 */
@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  }

  findByGoogleId(googleId: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { googleId } });
  }

  create(data: Prisma.UserCreateInput): Promise<User> {
    return this.prisma.user.create({ data });
  }

  update(id: string, data: Prisma.UserUpdateInput): Promise<User> {
    return this.prisma.user.update({ where: { id }, data });
  }

  /** Links a Google identity to an existing local account. */
  linkGoogleAccount(
    id: string,
    params: { googleId: string; avatarUrl?: string | null; providers: AuthProvider[] },
  ): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data: {
        googleId: params.googleId,
        avatarUrl: params.avatarUrl ?? undefined,
        emailVerified: true,
        providers: { set: params.providers },
      },
    });
  }
}
