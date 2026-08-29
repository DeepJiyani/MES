import { IsString, IsNotEmpty, IsOptional, IsUUID, IsIn, IsArray, ValidateNested, ArrayMinSize } from 'class-validator';
import { Type } from 'class-transformer';

export class InwardLotItemDto {
  @IsNotEmpty()
  @IsUUID()
  quality_id: string;

  @IsOptional()
  @IsString()
  voucher_number?: string;

  @IsNotEmpty()
  @IsString()
  total_received_meters: string;

  @IsOptional()
  @IsString()
  reference_number?: string;
}

export class CreateMultipleInwardLotsDto {
  @IsNotEmpty()
  @IsString()
  @IsIn(['MATERIAL_TRANSFER', 'SAMPLE'])
  inward_type: string;

  @IsNotEmpty()
  @IsUUID()
  customer_id: string;

  @IsNotEmpty()
  @IsUUID()
  weaver_id: string;

  @IsOptional()
  @IsString()
  total_received_meters?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InwardLotItemDto)
  lots: InwardLotItemDto[];
}
