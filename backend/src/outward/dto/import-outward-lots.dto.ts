import { IsString, IsNotEmpty, IsOptional, IsArray, ValidateNested, ArrayMinSize, IsNumberString, IsInt, Min, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class ImportedOutwardRowDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(64)
  lot_number: string;

  @IsOptional()
  @IsString()
  outward_date?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  outward_takas?: number;

  @IsNotEmpty()
  @IsNumberString()
  outward_meters: string;

  @IsOptional()
  @IsNumberString()
  f_meters?: string;

  @IsOptional()
  @IsNumberString()
  s_meters?: string;

  @IsOptional()
  @IsString()
  balance_meters?: string;

  @IsOptional()
  @IsString()
  party_name?: string;

  @IsOptional()
  @IsString()
  quality_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  bill_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  challan_number?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class ImportOutwardLotsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ImportedOutwardRowDto)
  rows: ImportedOutwardRowDto[];
}
