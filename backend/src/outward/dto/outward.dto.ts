import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, IsUUID, Min, Max, ValidateNested, ArrayMinSize, IsArray } from 'class-validator';
import { Type } from 'class-transformer';

export class OutwardItemDto {
  @IsUUID()
  program_id: string;

  @IsOptional()
  @IsNumber()
  @Min(0.001)
  quantity_meters?: number;

  @IsOptional()
  @IsNumber()
  @Min(0.001)
  quantity_kg?: number;

  @IsNumber()
  @Min(0.001)
  rate: number;
}

export class CreateOutwardBillDto {
  @IsUUID()
  customer_id: string;

  @IsDateString()
  dispatch_date: string;

  @IsEnum(['METER', 'KG'])
  billing_unit: string;

  @IsNumber()
  @Min(0.001)
  @Max(100.000)
  configured_margin_percent: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OutwardItemDto)
  items: OutwardItemDto[];
}
