import { IsString, IsBoolean, IsOptional, IsNotEmpty, IsIn, IsArray, IsUUID } from 'class-validator';

export class CreateQualityDto {
  @IsNotEmpty()
  @IsString()
  quality_name: string;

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
  @IsUUID('4', { each: true })
  customer_ids?: string[];

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
