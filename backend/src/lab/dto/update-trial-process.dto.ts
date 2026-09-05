import { IsUUID, IsOptional, IsString } from 'class-validator';

export class UpdateTrialProcessDto {
  @IsOptional()
  @IsUUID()
  process_id?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
