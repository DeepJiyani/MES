import { IsString, IsBoolean, IsOptional, IsNotEmpty } from 'class-validator';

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
  @IsBoolean()
  is_active?: boolean;
}
