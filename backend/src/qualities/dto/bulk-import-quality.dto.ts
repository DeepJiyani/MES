import { IsString, IsBoolean, IsOptional, IsNotEmpty, IsArray, ValidateNested, ArrayMinSize, IsInt, Min, IsIn, ValidateIf } from 'class-validator';
import { Type, Transform } from 'class-transformer';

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
  fabric_type?: string;

  @IsOptional()
  @IsString()
  construction?: string;

  @IsOptional()
  @Transform(({ value }) => (value !== undefined && value !== null && value !== '' ? String(value) : undefined))
  @ValidateIf((o) => typeof o.width !== 'number')
  @IsString()
  width?: string | number;

  @IsOptional()
  @Transform(({ value }) => (value !== undefined && value !== null && value !== '' ? String(value) : undefined))
  @ValidateIf((o) => typeof o.weight_gsm !== 'number')
  @IsString()
  weight_gsm?: string | number;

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
  @IsString()
  @IsIn(['ACTIVE', 'DEACTIVATED', 'INACTIVE', 'active', 'deactivated', 'inactive'], {
    message: 'status must be either ACTIVE, DEACTIVATED, or INACTIVE',
  })
  status?: string;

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
