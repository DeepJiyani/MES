import { IsArray, IsNotEmpty, IsUUID } from 'class-validator';

export class ReorderTrialStepsDto {
  @IsNotEmpty()
  @IsArray()
  @IsUUID('4', { each: true })
  step_ids: string[];
}
