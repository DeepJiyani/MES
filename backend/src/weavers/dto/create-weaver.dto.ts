import { IsString, IsBoolean, IsOptional, IsNotEmpty, IsIn } from 'class-validator';

export class CreateWeaverDto {
  @IsNotEmpty()
  @IsString()
  weaver_name: string;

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
  @IsString()
  @IsIn(['ACTIVE', 'DEACTIVATED', 'INACTIVE', 'active', 'deactivated', 'inactive'], {
    message: 'status must be either ACTIVE, DEACTIVATED, or INACTIVE',
  })
  status?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
