import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, IsUUID, Min, ValidateNested, ArrayMinSize, IsArray, IsEmail } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateEmployeeDto {
  @IsString()
  employee_code: string;

  @IsString()
  full_name: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsUUID()
  role_id: string;

  @IsNumber()
  @Min(0)
  monthly_base_salary: number;

  @IsOptional()
  @IsDateString()
  joining_date?: string;
}

export class UpdateEmployeeDto {
  @IsOptional()
  @IsString()
  full_name?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthly_base_salary?: number;

  @IsOptional()
  @IsEnum(['ACTIVE', 'INACTIVE', 'TERMINATED'])
  status?: string;
}

export class AttendanceRecordDto {
  @IsDateString()
  log_date: string;

  @IsEnum(['PRESENT', 'HALF_DAY', 'ABSENT'])
  status: string;

  @IsOptional()
  @IsString()
  shift?: string;

  @IsOptional()
  @IsDateString()
  check_in?: string;

  @IsOptional()
  @IsDateString()
  check_out?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class BatchAttendanceDto {
  @IsUUID()
  employee_id: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AttendanceRecordDto)
  records: AttendanceRecordDto[];
}
