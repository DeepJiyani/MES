import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, ValidateIf } from 'class-validator';

export enum QcStatus {
  PASS = 'PASS',
  HOLD = 'HOLD',
  FAIL = 'FAIL',
}

export class CreateQcDto {
  @IsUUID()
  program_id: string;

  @IsUUID()
  process_execution_id: string;

  @IsEnum(QcStatus)
  qc_status: QcStatus;

  @ValidateIf(o => o.qc_status === QcStatus.FAIL)
  @IsString()
  defect_type?: string;

  @ValidateIf(o => o.qc_status === QcStatus.FAIL)
  @IsNumber()
  damaged_meters?: number;

  @IsOptional()
  @IsString()
  remarks?: string;
}
