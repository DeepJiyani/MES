import { PartialType } from '@nestjs/mapped-types';
import { CreateColorDto } from './create-color.dto';
import { IsNumber, IsOptional } from 'class-validator';

export class UpdateColorDto extends PartialType(CreateColorDto) {
}
