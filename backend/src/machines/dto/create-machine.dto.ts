import { IsString, IsBoolean, IsOptional, IsNumber, IsNotEmpty } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';

export class CreateMachineDto {
  @IsNotEmpty()
  @IsString()
  machine_name: string;

  @IsNotEmpty()
  @IsString()
  machine_class: string;

  @IsNotEmpty()
  @IsString()
  min_capacity_kg: string;

  @IsNotEmpty()
  @IsString()
  max_capacity_kg: string;

  @IsNotEmpty()
  @IsNumber()
  kanban_column_order: number;

  @IsOptional()
  @IsBoolean()
  is_operational?: boolean;

  @IsNotEmpty()
  @IsString()
  status: string;

}
