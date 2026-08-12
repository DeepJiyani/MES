import { PartialType } from '@nestjs/mapped-types';
import { CreateQualityDto } from './create-quality.dto';
import { IsNumber, IsOptional } from 'class-validator';

export class UpdateQualityDto extends PartialType(CreateQualityDto) {
}
