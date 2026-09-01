import { IsString, IsUUID, IsOptional } from 'class-validator';

export class DuplicateTrialDto {
  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsUUID()
  weaver_id?: string;

  @IsOptional()
  @IsUUID()
  quality_id?: string;

  @IsOptional()
  @IsUUID()
  color_id?: string;

  @IsOptional()
  @IsString()
  target_color?: string;

  @IsOptional()
  @IsString()
  color_density_percent?: string;

  @IsOptional()
  @IsString()
  gsm?: string;

  @IsOptional()
  @IsString()
  glm?: string;
}
