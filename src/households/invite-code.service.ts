import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { customAlphabet } from 'nanoid';

import { PrismaService } from '../prisma/prisma.service';

// Crockford-style alphabet: no 0/O or 1/I, so codes survive being read aloud.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const MAX_ATTEMPTS = 5;

@Injectable()
export class InviteCodeService {
  private readonly logger = new Logger(InviteCodeService.name);
  private readonly nanoid = customAlphabet(ALPHABET, CODE_LENGTH);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * 31^8 ≈ 8.5e11 possibilities, so a collision is already unlikely; the DB
   * unique constraint remains the real guarantee and this loop just avoids
   * surfacing that as an error.
   */
  async generateUnique(): Promise<string> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const code = this.nanoid();
      const existing = await this.prisma.household.findUnique({
        where: { inviteCode: code },
        select: { id: true },
      });

      if (!existing) {
        return code;
      }

      this.logger.warn(`Invite code collision on attempt ${attempt + 1}`);
    }

    throw new InternalServerErrorException('Не вдалося згенерувати унікальний код запрошення');
  }
}
