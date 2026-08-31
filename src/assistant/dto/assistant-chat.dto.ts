import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export class AssistantMessageDto {
  @IsIn(['user', 'assistant'])
  role!: 'user' | 'assistant';

  @IsString()
  content!: string;
}

export class AssistantMemberDto {
  @IsString()
  name!: string;

  @IsNumber()
  points!: number;

  @IsNumber()
  streak!: number;
}

export class AssistantTasksDto {
  @IsNumber()
  active!: number;

  @IsNumber()
  overdue!: number;

  @IsNumber()
  done!: number;

  @IsObject()
  assignedByName!: Record<string, number>;

  @IsObject()
  doneByName!: Record<string, number>;
}

export class AssistantDebtDto {
  @IsOptional()
  @IsString()
  debtor?: string;

  @IsOptional()
  @IsString()
  creditor?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class AssistantContextDto {
  @IsOptional()
  @IsString()
  household?: string;

  @IsOptional()
  @IsString()
  me?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssistantMemberDto)
  members!: AssistantMemberDto[];

  @ValidateNested()
  @Type(() => AssistantTasksDto)
  tasks!: AssistantTasksDto;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssistantDebtDto)
  debts!: AssistantDebtDto[];
}

export class AssistantChatDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AssistantMessageDto)
  messages!: AssistantMessageDto[];

  @IsOptional()
  @IsString()
  lang?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AssistantContextDto)
  context?: AssistantContextDto;
}