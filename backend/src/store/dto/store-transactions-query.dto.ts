import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class StoreTransactionsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  chemical_id?: string;

  @IsOptional()
  @IsString()
  transaction_type?: string;
}
