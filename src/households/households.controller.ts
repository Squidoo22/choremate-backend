import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateHouseholdDto } from './dto/create-household.dto';
import { HouseholdResponseDto } from './dto/household-response.dto';
import { JoinHouseholdDto } from './dto/join-household.dto';
import { HouseholdsService } from './households.service';

@ApiTags('households')
@ApiBearerAuth()
@Controller('households')
export class HouseholdsController {
  constructor(private readonly householdsService: HouseholdsService) {}

  @Post()
  @ApiOperation({
    summary: 'Створити спільний простір',
    description:
      'Творець стає адміністратором. У відповіді повертається унікальний inviteCode та готове посилання inviteLink.',
  })
  @ApiCreatedResponse({ type: HouseholdResponseDto })
  create(
    @Body() dto: CreateHouseholdDto,
    @CurrentUser('id') userId: string,
  ): Promise<HouseholdResponseDto> {
    return this.householdsService.create(dto, userId);
  }

  @Post('join')
  @HttpCode(HttpStatus.OK)
  // Tighter than the global limit: this is the only endpoint where an invite
  // code can be guessed, so failed attempts should be expensive.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Приєднатися до простору за кодом запрошення',
    description: 'Приймає `inviteCode` або `invite_code`. Регістр і роздільники ігноруються.',
  })
  @ApiOkResponse({ type: HouseholdResponseDto })
  @ApiNotFoundResponse({ description: 'Простір із таким кодом не знайдено' })
  @ApiConflictResponse({ description: 'Користувач уже є учасником' })
  join(
    @Body() dto: JoinHouseholdDto,
    @CurrentUser('id') userId: string,
  ): Promise<HouseholdResponseDto> {
    return this.householdsService.join(dto, userId);
  }

  @Get()
  @ApiOperation({ summary: 'Простори поточного користувача' })
  @ApiOkResponse({ type: [HouseholdResponseDto] })
  findMine(@CurrentUser('id') userId: string): Promise<HouseholdResponseDto[]> {
    return this.householdsService.findMine(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Дані простору та його учасників' })
  @ApiOkResponse({ type: HouseholdResponseDto })
  @ApiForbiddenResponse({ description: 'Користувач не є учасником простору' })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<HouseholdResponseDto> {
    return this.householdsService.findOne(id, userId);
  }
}
