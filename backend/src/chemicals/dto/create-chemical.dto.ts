import { IsString, IsBoolean, IsOptional, IsNotEmpty, Matches } from 'class-validator';

export class CreateChemicalDto {
  @IsOptional()
  @IsString()
  chemical_code?: string;

  @IsNotEmpty()
  @IsString()
  chemical_name: string;

  @IsOptional()
  chemical_group?: string | string[];

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  visual_icon?: string;

  @IsOptional()
  @IsString()
  color_tag?: string;

  @IsOptional()
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/, { message: 'color_code must be a 6-character hex color code (e.g. #FF0000)' })
  color_code?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
