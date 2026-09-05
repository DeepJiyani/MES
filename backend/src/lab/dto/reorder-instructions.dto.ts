import { IsArray, IsUUID } from 'class-validator';

export class ReorderInstructionsDto {
  @IsArray()
  @IsUUID('4', { each: true })
  instruction_ids: string[];
}
