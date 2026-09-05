import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class OutwardQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  lot_id?: string;

  @IsOptional()
  @IsString()
  customer_id?: string;

  @IsOptional()
  @IsString()
  dispatch_date?: string;
}
