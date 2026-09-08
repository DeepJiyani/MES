import { IsOptional, IsUUID, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class RecipesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsUUID()
  quality_id?: string;

  @IsOptional()
  @IsUUID()
  weaver_id?: string;

  @IsOptional()
  @IsString()
  include_draft?: string;

  @IsOptional()
  @IsString()
  deduplicate?: string;
}
