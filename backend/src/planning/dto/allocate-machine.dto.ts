import { IsUUID } from 'class-validator';

export class AllocateMachineDto {
  @IsUUID()
  program_step_id: string;

  @IsUUID()
  machine_id: string;
}
