import { IsUUID, IsDateString, IsOptional, IsInt, Min, IsNotEmpty, IsNumberString } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateProgramDirectDto {
  @IsNotEmpty()
  @IsUUID()
  lot_id: string;

  @IsNotEmpty()
  @IsUUID()
  recipe_id: string;

  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsUUID()
  weaver_id?: string;

  @IsOptional()
  @IsUUID()
  quality_id?: string;

  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  number_of_rolls: number;

  @IsOptional()
  @IsNumberString()
  meters_used?: string;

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
  @Type(() => Number)
  @IsInt()
  @Min(0)
  priority?: number;
}
