import { IsArray, IsUUID } from 'class-validator';

export class ReorderOperationsDto {
  @IsArray()
  @IsUUID('4', { each: true })
  operation_ids: string[];
}
