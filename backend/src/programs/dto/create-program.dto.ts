import { IsUUID, IsNumberString, IsDateString, IsOptional, IsInt, Min } from 'class-validator';

export class CreateProgramDto {
  @IsUUID()
  shade_split_id: string;

  @IsUUID()
  recipe_id: string;

  @IsNumberString()
  assigned_shade_meters: string;

  @IsOptional()
  @IsNumberString()
  total_water_liters?: string;

  @IsOptional()
  @IsNumberString()
  total_fabric_weight_kg?: string;

  @IsOptional()
  @IsDateString()
  expected_completion_date?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  priority?: number;
}
