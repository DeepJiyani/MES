import { IsString, IsBoolean, IsOptional, IsNotEmpty, IsArray, ValidateNested, ArrayMinSize, IsInt, Min, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class ImportColorRowDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  row_number?: number;

  @IsNotEmpty({ message: 'Color Name is required' })
  @IsString()
  color_name: string;

  @IsOptional()
  @IsString()
  color_code?: string;

  @IsOptional()
  @IsString()
  color_group?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  description?: string;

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

export class BulkImportColorsDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one color row is required for import' })
  @ValidateNested({ each: true })
  @Type(() => ImportColorRowDto)
  records: ImportColorRowDto[];
}
