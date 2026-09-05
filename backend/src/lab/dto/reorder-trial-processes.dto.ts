import { IsArray, IsUUID } from 'class-validator';

export class ReorderTrialProcessesDto {
  @IsArray()
  @IsUUID('4', { each: true })
  process_ids: string[];
}
