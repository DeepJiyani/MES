import { IsOptional, IsString, IsUUID, IsObject } from 'class-validator';

export class UpdateInstructionDto {
  @IsOptional()
  @IsString()
  instruction_type?: string;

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
}
