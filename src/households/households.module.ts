import { Module } from '@nestjs/common';

import { HouseholdsController } from './households.controller';
import { HouseholdsRepository } from './households.repository';
import { HouseholdsService } from './households.service';
import { InviteCodeService } from './invite-code.service';

@Module({
  controllers: [HouseholdsController],
  providers: [HouseholdsService, HouseholdsRepository, InviteCodeService],
  exports: [HouseholdsService, HouseholdsRepository],
})
export class HouseholdsModule {}
