import { PartialType } from '@nestjs/mapped-types';
import { CreateWeaverDto } from './create-weaver.dto';
import { IsNumber, IsOptional } from 'class-validator';

export class UpdateWeaverDto extends PartialType(CreateWeaverDto) {
}
