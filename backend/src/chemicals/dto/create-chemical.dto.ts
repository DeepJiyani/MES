import { IsString, IsBoolean, IsOptional, IsNotEmpty, Matches, ValidateIf } from 'class-validator';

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
  @ValidateIf((o) => o.color_code !== undefined && o.color_code !== null && o.color_code !== '')
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/, { message: 'Color code must be a valid hex color code in #RRGGBB format' })
  color_code?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
