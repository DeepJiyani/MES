import { PartialType } from '@nestjs/mapped-types';
import { CreateChemicalDto } from './create-chemical.dto';
import { IsNumber, IsOptional } from 'class-validator';

export class UpdateChemicalDto extends PartialType(CreateChemicalDto) {
}
