import { IsString, IsNotEmpty, IsNumber, IsOptional, IsUUID, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateStepSubProcessChemicalDto {
  @IsNotEmpty()
  @IsUUID()
  chemical_id: string;

  @IsNotEmpty()
  @IsString()
  dosage: string;

  @IsNotEmpty()
  @IsString()
  unit: string;
}

export class CreateStepSubProcessDto {
  @IsOptional()
  @IsUUID()
  sub_process_id?: string;

  @IsNotEmpty()
  @IsString()
  sub_process_name: string;

  @IsNotEmpty()
  @IsNumber()
  sequence_no: number;

  @IsOptional()
  @IsString()
  temperature_target?: string;

  @IsOptional()
  @IsString()
  dwell_time?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateStepSubProcessChemicalDto)
  chemicals?: CreateStepSubProcessChemicalDto[];
}
