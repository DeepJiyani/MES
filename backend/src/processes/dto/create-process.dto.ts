import { IsString, IsBoolean, IsOptional, IsNotEmpty, IsArray } from 'class-validator';

export class CreateProcessDto {
  @IsNotEmpty()
  @IsString()
  process_name: string;

  @IsNotEmpty()
  @IsString()
  required_machine_class: string;

  @IsOptional()
  @IsString()
  primary_objective?: string;

  @IsOptional()
  @IsString()
  visual_icon?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicable_parameters?: string[];

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
