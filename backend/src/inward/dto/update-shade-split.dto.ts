import { IsString, IsOptional, IsUUID, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { RollAllocationItemDto } from './create-shade-split.dto';

export class UpdateShadeSplitDto {
  @IsOptional()
  @IsUUID()
  color_id?: string;

  @IsOptional()
  @IsString()
  allocated_meters?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RollAllocationItemDto)
  roll_allocations?: RollAllocationItemDto[];

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  roll_ids?: string[];
}
