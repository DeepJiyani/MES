import { IsUUID } from 'class-validator';

export class DeallocateMachineDto {
  @IsUUID()
  execution_id: string;
}
