import { PartialType } from '@nestjs/mapped-types';
import { CreateMachineDto } from './create-machine.dto';
import { IsNumber, IsOptional } from 'class-validator';

export class UpdateMachineDto extends PartialType(CreateMachineDto) {
  @IsOptional()
  @IsNumber()
  version?: number;
}
