import { IsString, IsNotEmpty, IsOptional, IsUUID, IsArray, ValidateNested, ArrayMinSize, IsNumberString, IsInt, MaxLength } from 'class-validator';
import { Type, Transform } from 'class-transformer';

export class ImportedLotRowDto {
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
  @IsUUID()
  color_id?: string;

  @IsOptional()
  @IsString()
  import_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  group_code?: string;

  @IsOptional()
  @Transform(({ value }) => (value === null || value === undefined ? undefined : String(value).trim()))
  @IsString()
  challan_number?: string;

  @IsOptional()
  @IsString()
  lot_id?: string;

  @IsOptional()
  @IsString()
  lot_number?: string;

  @IsNotEmpty()
  @IsNumberString()
  total_received_meters: string;

  @IsOptional()
  @IsNumberString()
  received_kg?: string;

  @IsOptional()
  @Transform(({ value }) => (value === null || value === undefined || (typeof value === 'string' && value.trim() === '') ? null : Number(value)))
  @IsInt()
  received_takas?: number | null;

  @IsOptional()
  @IsNumberString()
  glm?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class ImportExcelLotsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ImportedLotRowDto)
  lots: ImportedLotRowDto[];
}
