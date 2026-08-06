import { Injectable } from '@nestjs/common';
import { Household, HouseholdMember, Role, User } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';

export type HouseholdWithMembers = Household & { members: (HouseholdMember & { user: User })[] };

const withMembers = {
  members: {
    include: { user: true },
    orderBy: { joinedAt: 'asc' },
  },
} as const;

@Injectable()
export class HouseholdsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Creates the household and its creator's ADMIN membership in one write, so a
   * space can never exist without an administrator.
   */
  createWithAdmin(params: {
    name: string;
    inviteCode: string;
    creatorId: string;
  }): Promise<HouseholdWithMembers> {
    return this.prisma.household.create({
      data: {
        name: params.name,
        inviteCode: params.inviteCode,
        members: {
          create: { userId: params.creatorId, role: Role.ADMIN },
        },
      },
      include: withMembers,
    });
  }

  findById(id: string): Promise<HouseholdWithMembers | null> {
    return this.prisma.household.findUnique({ where: { id }, include: withMembers });
  }

  findByInviteCode(inviteCode: string): Promise<Household | null> {
    return this.prisma.household.findUnique({ where: { inviteCode } });
  }

  findMembership(userId: string, householdId: string): Promise<HouseholdMember | null> {
    return this.prisma.householdMember.findUnique({
      where: { userId_householdId: { userId, householdId } },
    });
  }

  addMember(userId: string, householdId: string, role: Role = Role.MEMBER) {
    return this.prisma.householdMember.create({ data: { userId, householdId, role } });
  }

  listForUser(userId: string): Promise<HouseholdWithMembers[]> {
    return this.prisma.household.findMany({
      where: { members: { some: { userId } } },
      include: withMembers,
      orderBy: { createdAt: 'desc' },
    });
  }
}
