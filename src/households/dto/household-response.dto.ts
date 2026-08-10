import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Household, HouseholdMember, Role, User } from '@prisma/client';

export class HouseholdMemberResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: Role })
  role!: Role;

  @ApiProperty()
  joinedAt!: Date;

  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ example: 'Анна' })
  name!: string;

  @ApiProperty({ example: 'anna@example.com' })
  email!: string;

  @ApiPropertyOptional({ nullable: true })
  avatarUrl!: string | null;

  @ApiProperty({ example: 0 })
  points!: number;
}

export class HouseholdResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Наша квартира' })
  name!: string;

  @ApiProperty({ example: 'K7M2QPXR', description: 'Унікальний код запрошення' })
  inviteCode!: string;

  @ApiProperty({
    example: 'http://localhost:5173/join/K7M2QPXR',
    description: 'Готове посилання-запрошення для нового учасника',
  })
  inviteLink!: string;

  @ApiProperty({ type: [HouseholdMemberResponseDto] })
  members!: HouseholdMemberResponseDto[];

  @ApiProperty()
  createdAt!: Date;
}

type MemberWithUser = HouseholdMember & { user: User };
type HouseholdWithMembers = Household & { members: MemberWithUser[] };

export function toHouseholdResponse(
  household: HouseholdWithMembers,
  inviteLink: string,
): HouseholdResponseDto {
  return {
    id: household.id,
    name: household.name,
    inviteCode: household.inviteCode,
    inviteLink,
    createdAt: household.createdAt,
    members: household.members.map((member) => ({
      id: member.id,
      role: member.role,
      joinedAt: member.joinedAt,
      userId: member.userId,
      name: member.user.name,
      email: member.user.email,
      avatarUrl: member.user.avatarUrl,
      points: member.user.points,
    })),
  };
}
