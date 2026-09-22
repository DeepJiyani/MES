import { IsString, IsNotEmpty, IsOptional, IsUUID, IsIn, IsNumberString, IsInt } from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateInwardLotDto {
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
  remarks?: string;
}
