import { IsString, IsNotEmpty, IsNumber, IsOptional, IsUUID, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateStepChemicalDto } from './create-step-chemical.dto';
import { CreateStepColorDto } from './create-step-color.dto';
import { CreateStepSubProcessDto } from './create-step-sub-process.dto';

export class CreateTrialStepDto {
  @IsNotEmpty()
  @IsNumber()
  sequence_no: number;

  @IsNotEmpty()
  @IsUUID()
  process_id: string;

  @IsOptional()
  @IsString()
  temperature_target?: string;

  @IsOptional()
  @IsString()
  ramp_rate?: string;

  @IsOptional()
  @IsString()
  dwell_time?: string;

  @IsOptional()
  @IsString()
  gsm?: string;

  @IsOptional()
  @IsString()
  glm?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateStepChemicalDto)
  chemicals?: CreateStepChemicalDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateStepColorDto)
  colors?: CreateStepColorDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateStepSubProcessDto)
  sub_processes?: CreateStepSubProcessDto[];

  @IsOptional()
  @IsArray()
  technical_parameters?: Record<string, string>[];
}


