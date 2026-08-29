import { IsString, IsOptional, IsNumber, IsUUID, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateStepChemicalDto } from './create-step-chemical.dto';

export class UpdateTrialStepDto {
  @IsOptional()
  @IsNumber()
  sequence_no?: number;

  @IsOptional()
  @IsUUID()
  process_id?: string;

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
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateStepChemicalDto)
  chemicals?: CreateStepChemicalDto[];
}

