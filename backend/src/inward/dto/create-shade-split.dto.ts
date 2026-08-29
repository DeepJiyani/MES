import { IsString, IsNotEmpty, IsUUID, IsOptional, IsArray, ValidateNested, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class RollAllocationItemDto {
  @IsNotEmpty()
  @IsUUID()
  piece_id: string;

  @IsOptional()
  @IsString()
  allocated_meters?: string;
}

export class CreateShadeSplitDto {
  @IsOptional()
  @IsUUID()
  color_id?: string;

  @IsNotEmpty({ message: 'Recipe/Lab Trial is required' })
  @IsUUID(undefined, { message: 'Recipe/Lab Trial must be a valid UUID' })
  recipe_id: string;

  @IsOptional()
  @IsString()
  allocated_meters?: string;

  @IsOptional()
  @IsString()
  expected_completion_date?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  priority?: number;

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
