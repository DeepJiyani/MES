import { IsNotEmpty, IsOptional, IsString, IsUUID, IsInt } from 'class-validator';

export class CreateOperationDto {
  @IsNotEmpty()
  @IsString()
  operation_name: string;

  @IsOptional()
  @IsUUID()
  operation_type_id?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsInt()
  insert_after_sequence_no?: number;
}
