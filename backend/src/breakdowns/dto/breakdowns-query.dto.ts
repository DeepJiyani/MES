import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class BreakdownsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  machine_id?: string;
}
