import { IsString, IsBoolean, IsOptional, IsNotEmpty, IsArray, ValidateNested, ArrayMinSize, IsInt, Min, Matches, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class ImportChemicalRowDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  row_number?: number;

  @IsNotEmpty({ message: 'Chemical Name is required' })
  @IsString()
  chemical_name: string;

  @IsOptional()
  @IsString()
  chemical_code?: string;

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
  @IsString()
  @IsIn(['ACTIVE', 'DEACTIVATED', 'INACTIVE', 'active', 'deactivated', 'inactive'], {
    message: 'status must be either ACTIVE, DEACTIVATED, or INACTIVE',
  })
  status?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class BulkImportChemicalsDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one chemical row is required for import' })
  @ValidateNested({ each: true })
  @Type(() => ImportChemicalRowDto)
  records: ImportChemicalRowDto[];
}
