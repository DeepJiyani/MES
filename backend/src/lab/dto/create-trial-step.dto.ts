import { IsString, IsNotEmpty, IsNumber, IsOptional, IsUUID } from 'class-validator';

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
}
