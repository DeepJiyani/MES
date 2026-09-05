import { IsNotEmpty, IsOptional, IsString, IsUUID, IsObject, IsInt } from 'class-validator';

export class CreateInstructionDto {
  @IsNotEmpty()
  @IsString()
  instruction_type: string;

  @IsOptional()
  @IsObject()
  params?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  chemical_id?: string;

  @IsOptional()
  @IsUUID()
  color_id?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsInt()
  insert_after_sequence_no?: number;
}
