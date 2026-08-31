import {
  Body,
  Controller,
  Post,
} from '@nestjs/common';

import { AssistantChatDto } from './dto/assistant-chat.dto';
import { AssistantService } from './assistant.service';

@Controller('assistant')
export class AssistantController {
  constructor(
    private readonly assistantService: AssistantService,
  ) {}

  @Post('chat')
  async chat(@Body() dto: AssistantChatDto) {
    return this.assistantService.chat(
      dto.messages,
      dto.context,
    );
  }
}