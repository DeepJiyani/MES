import { IsString, IsBoolean, IsOptional, IsNotEmpty } from 'class-validator';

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
  color_code?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
