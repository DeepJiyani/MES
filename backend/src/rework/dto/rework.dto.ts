import { IsString, IsUUID, MinLength, IsArray, IsInt, IsOptional } from 'class-validator';

export class CreateReworkDto {
  @IsUUID()
  program_id: string;

  @IsUUID()
  qc_record_id: string;

  @IsString()
  rework_type: string;

  @IsString()
  @MinLength(10)
  reason: string;
}

export class ApproveReworkDto {
  @IsArray()
  @IsUUID(4, { each: true })
  corrective_process_ids: string[];

  @IsOptional()
  @IsInt()
  recipe_revision_no?: number;
}
