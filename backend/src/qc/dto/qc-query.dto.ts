import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class QcQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  program_id?: string;
}
