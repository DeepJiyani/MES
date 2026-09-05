import { IsString, IsBoolean, IsOptional, IsNumber, IsNotEmpty } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';

export class CreateMachineDto {
  @IsNotEmpty()
  @IsString()
  machine_name: string;

  @IsOptional()
  @IsString()
  machine_class?: string;

  @IsOptional()
  @IsString()
  min_capacity_kg?: string;

  @IsOptional()
  @IsString()
  max_capacity_kg?: string;

  @IsOptional()
  @IsNumber()
  kanban_column_order?: number;

  @IsOptional()
  @IsBoolean()
  is_operational?: boolean;

  @IsOptional()
  @IsString()
  status?: string;

}
