import { IsUUID, IsNotEmpty, IsOptional, IsString, IsInt } from 'class-validator';

export class CreateTrialProcessDto {
  @IsNotEmpty()
  @IsUUID()
  process_id: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsInt()
  insert_after_sequence_no?: number;
}
