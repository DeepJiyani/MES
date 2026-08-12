import { IsString, IsBoolean, IsOptional, IsNumber, IsNotEmpty } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';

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
  @IsBoolean()
  is_active?: boolean;

}
