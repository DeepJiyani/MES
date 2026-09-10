import { IsString, IsBoolean, IsOptional, IsNotEmpty, IsArray, ValidateNested, ArrayMinSize, IsInt, Min, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class ImportQualityRowDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  row_number?: number;

  @IsNotEmpty({ message: 'Quality Name is required' })
  @IsString()
  quality_name: string;

  @IsOptional()
  @IsString()
  quality_code?: string;

  @IsOptional()
  @IsString()
  fiber_type?: string;

  @IsOptional()
  @IsString()
  construction?: string;

  @IsOptional()
  @IsString()
  width?: string;

  @IsOptional()
  @IsString()
  weight_gsm?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(['GLOBAL', 'CUSTOMER_SPECIFIC'])
  customer_scope?: 'GLOBAL' | 'CUSTOMER_SPECIFIC';

  @IsOptional()
  @IsArray()
  customer_ids?: string[];

  @IsOptional()
  @IsString()
  assigned_customers?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class BulkImportQualitiesDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one quality row is required for import' })
  @ValidateNested({ each: true })
  @Type(() => ImportQualityRowDto)
  records: ImportQualityRowDto[];
}
