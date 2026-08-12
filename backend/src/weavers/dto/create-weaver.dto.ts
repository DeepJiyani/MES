import { IsString, IsBoolean, IsOptional, IsNumber, IsNotEmpty } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';

export class CreateWeaverDto {
  @IsNotEmpty()
  @IsString()
  weaver_name: string;

  @IsNotEmpty()
  @IsString()
  loom_type: string;

  @IsNotEmpty()
  @IsString()
  city_cluster: string;

  @IsOptional()
  @IsString()
  specialties?: string;

  @IsOptional()
  @IsString()
  quality_rating?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

}
