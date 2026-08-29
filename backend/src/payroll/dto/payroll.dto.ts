import { IsDateString, IsEnum, IsNumber, IsOptional, IsUUID, Min, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class CalculatePayrollDto {
  @IsUUID()
  employee_id: string;

  @IsDateString()
  payroll_month: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  deductions?: number;
}

export class DeductionMapDto {
  @IsUUID()
  employee_id: string;

  @IsNumber()
  @Min(0)
  amount: number;
}

export class CalculateAllPayrollDto {
  @IsDateString()
  payroll_month: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeductionMapDto)
  deductions_map?: DeductionMapDto[];
}

export class UpdatePayrollStatusDto {
  @IsEnum(['FINAL', 'PAID'])
  status: 'FINAL' | 'PAID';
}
