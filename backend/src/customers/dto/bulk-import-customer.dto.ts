import { IsString, IsBoolean, IsOptional, IsNotEmpty, IsArray, ValidateNested, ArrayMinSize, IsInt, Min, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class ImportCustomerRowDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  row_number?: number;

  @IsNotEmpty({ message: 'Company Name is required' })
  @IsString()
  company_name: string;

  @IsOptional()
  @IsString()
  customer_code?: string;

  @IsOptional()
  @IsString()
  billing_address?: string;

  @IsOptional()
  @IsString()
  tax_identifier?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  email?: string;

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

export class BulkImportCustomersDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one customer row is required for import' })
  @ValidateNested({ each: true })
  @Type(() => ImportCustomerRowDto)
  records: ImportCustomerRowDto[];
}
