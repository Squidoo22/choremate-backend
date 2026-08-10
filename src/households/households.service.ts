import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { Prisma } from '@prisma/client';

import { appConfig } from '../config/app.config';
import type { CreateHouseholdDto } from './dto/create-household.dto';
import { HouseholdResponseDto, toHouseholdResponse } from './dto/household-response.dto';
import type { JoinHouseholdDto } from './dto/join-household.dto';
import { HouseholdsRepository, HouseholdWithMembers } from './households.repository';
import { InviteCodeService } from './invite-code.service';

/** Prisma's unique-constraint violation. */
const DUPLICATE_KEY_ERROR = 'P2002';

@Injectable()
export class HouseholdsService {
  private readonly logger = new Logger(HouseholdsService.name);

  constructor(
    private readonly householdsRepository: HouseholdsRepository,
    private readonly inviteCodeService: InviteCodeService,
    @Inject(appConfig.KEY) private readonly config: ConfigType<typeof appConfig>,
  ) {}

  async create(dto: CreateHouseholdDto, creatorId: string): Promise<HouseholdResponseDto> {
    const inviteCode = await this.inviteCodeService.generateUnique();

    const household = await this.householdsRepository.createWithAdmin({
      name: dto.name,
      inviteCode,
      creatorId,
    });

    this.logger.log(`User ${creatorId} created household ${household.id}`);

    return this.present(household);
  }

  async join(dto: JoinHouseholdDto, userId: string): Promise<HouseholdResponseDto> {
    const household = await this.householdsRepository.findByInviteCode(dto.inviteCode);

    if (!household) {
      this.logger.warn(`User ${userId} used an unknown invite code`);
      throw new NotFoundException('Простір із таким кодом не знайдено');
    }

    const existing = await this.householdsRepository.findMembership(userId, household.id);

    if (existing) {
      throw new ConflictException('Ви вже є учасником цього простору');
    }

    try {
      await this.householdsRepository.addMember(userId, household.id);
    } catch (error) {
      // Two parallel joins can both pass the check above; the composite unique
      // index on (userId, householdId) is what actually prevents a double link.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === DUPLICATE_KEY_ERROR
      ) {
        throw new ConflictException('Ви вже є учасником цього простору');
      }

      throw error;
    }

    this.logger.log(`User ${userId} joined household ${household.id}`);

    return this.findOne(household.id, userId);
  }

  async findOne(id: string, userId: string): Promise<HouseholdResponseDto> {
    const household = await this.householdsRepository.findById(id);

    if (!household) {
      throw new NotFoundException('Простір не знайдено');
    }

    // Membership is checked here rather than in a guard so that the single
    // already-loaded query serves both the check and the response.
    if (!household.members.some((member) => member.userId === userId)) {
      throw new ForbiddenException('Ви не є учасником цього простору');
    }

    return this.present(household);
  }

  async findMine(userId: string): Promise<HouseholdResponseDto[]> {
    const households = await this.householdsRepository.listForUser(userId);
    return households.map((household) => this.present(household));
  }

  private present(household: HouseholdWithMembers): HouseholdResponseDto {
    return toHouseholdResponse(household, this.buildInviteLink(household.inviteCode));
  }

  private buildInviteLink(inviteCode: string): string {
    return `${this.config.clientUrl.replace(/\/+$/, '')}/join/${inviteCode}`;
  }
}
