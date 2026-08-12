import { IsString, IsBoolean, IsOptional, IsNumber, IsNotEmpty } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';

export class CreateChemicalDto {
  @IsNotEmpty()
  @IsString()
  chemical_name: string;

  @IsNotEmpty()
  @IsString()
  unit: string;

  @IsOptional()
  @IsString()
  visual_icon?: string;

  @IsOptional()
  @IsString()
  color_tag?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

}
