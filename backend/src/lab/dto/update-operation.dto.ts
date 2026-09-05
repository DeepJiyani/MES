import { IsOptional, IsString, IsUUID } from 'class-validator';

export class UpdateOperationDto {
  @IsOptional()
  @IsString()
  operation_name?: string;

  @IsOptional()
  @IsUUID()
  operation_type_id?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
