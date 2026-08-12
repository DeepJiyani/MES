import { IsString, IsOptional } from 'class-validator';

export class ApproveTrialDto {
  @IsOptional()
  @IsString()
  notes?: string;
}
