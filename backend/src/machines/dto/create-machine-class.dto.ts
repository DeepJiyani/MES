import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateMachineClassDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(64)
  class_name: string;
}

