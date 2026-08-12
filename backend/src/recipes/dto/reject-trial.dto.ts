import { IsString, IsOptional } from 'class-validator';

export class RejectTrialDto {
  @IsOptional()
  @IsString()
  reason?: string;
}
