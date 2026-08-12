import { IsString, IsNotEmpty, IsOptional, IsUUID, IsIn } from 'class-validator';

export class CreateInwardLotDto {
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

  @IsNotEmpty()
  @IsUUID()
  quality_id: string;

  @IsOptional()
  @IsString()
  voucher_number?: string;

  @IsNotEmpty()
  @IsString()
  total_received_meters: string;
}
