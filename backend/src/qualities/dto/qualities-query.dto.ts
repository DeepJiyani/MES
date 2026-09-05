import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class QualitiesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  customer_id?: string;
}
