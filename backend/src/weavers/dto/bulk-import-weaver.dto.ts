import { IsString, IsBoolean, IsOptional, IsNotEmpty, IsArray, ValidateNested, ArrayMinSize, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class ImportWeaverRowDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  row_number?: number;

  @IsNotEmpty({ message: 'Weaver Name is required' })
  @IsString()
  weaver_name: string;

  @IsOptional()
  @IsString()
  weaver_code?: string;

  @IsOptional()
  @IsString()
  loom_type?: string;

  @IsOptional()
  @IsString()
  city_cluster?: string;

  @IsOptional()
  @IsString()
  specialties?: string;

  @IsOptional()
  @IsString()
  quality_rating?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class BulkImportWeaversDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one weaver row is required for import' })
  @ValidateNested({ each: true })
  @Type(() => ImportWeaverRowDto)
  records: ImportWeaverRowDto[];
}
