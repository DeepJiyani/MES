import { IsString, IsUUID, IsOptional } from 'class-validator';

export class DuplicateRecipeDto {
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
}
