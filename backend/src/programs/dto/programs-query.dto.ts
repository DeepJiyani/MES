import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class ProgramsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  lot_id?: string;

  @IsOptional()
  @IsString()
  shade_split_id?: string;
}
