import { IsString, IsNotEmpty, IsOptional, IsUUID, IsIn, IsArray, ValidateNested, ArrayMinSize, IsNumberString, IsInt } from 'class-validator';
import { Type, Transform } from 'class-transformer';

export class InwardLotItemDto {
  @IsNotEmpty()
  @IsUUID()
  quality_id: string;

  @IsOptional()
  @IsString()
  challan_number?: string;

  @IsOptional()
  @IsString()
  lot_number?: string;

  @IsOptional()
  @IsString()
  voucher_number?: string;

  @IsOptional()
  @IsNumberString()
  total_received_meters?: string;

  @IsOptional()
  @IsNumberString()
  received_kg?: string;

  @IsOptional()
  @Transform(({ value }) => (value === null || value === undefined || (typeof value === 'string' && value.trim() === '') ? null : Number(value)))
  @IsInt()
  received_takas?: number | null;

  @IsOptional()
  @IsString()
  reference_number?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class CreateMultipleInwardLotsDto {
  @IsNotEmpty()
  @IsString()
  @IsIn(['MATERIAL_TRANSFER', 'SAMPLE'])
  inward_type: string;

  @IsNotEmpty()
  @IsUUID()
  customer_id: string;

  @IsOptional()
  @IsUUID()
  weaver_id?: string;

  @IsOptional()
  @IsString()
  challan_number?: string;

  @IsOptional()
  @IsString()
  lot_number?: string;

  @IsOptional()
  @IsNumberString()
  total_received_meters?: string;

  @IsOptional()
  @IsNumberString()
  received_kg?: string;

  @IsOptional()
  @Transform(({ value }) => (value === null || value === undefined || (typeof value === 'string' && value.trim() === '') ? null : Number(value)))
  @IsInt()
  received_takas?: number | null;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InwardLotItemDto)
  lots: InwardLotItemDto[];
}
