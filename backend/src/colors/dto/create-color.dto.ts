import { IsString, IsBoolean, IsOptional, IsNotEmpty, IsIn } from 'class-validator';

export class CreateColorDto {
  @IsNotEmpty()
  @IsString()
  color_name: string;

  @IsOptional()
  @IsString()
  color_code?: string;

  @IsOptional()
  @IsString()
  color_group?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  description?: string;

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
