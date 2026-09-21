import { IsString, IsBoolean, IsOptional, IsNotEmpty, IsIn, IsArray, IsUUID, ValidateIf } from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateQualityDto {
  @IsNotEmpty()
  @IsString()
  quality_name: string;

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
  @IsUUID('4', { each: true })
  customer_ids?: string[];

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
