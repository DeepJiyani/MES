import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class PayrollQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  payroll_month?: string;
}
