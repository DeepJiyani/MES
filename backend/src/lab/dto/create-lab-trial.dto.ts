import { IsString, IsNotEmpty, IsUUID, IsOptional, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateTrialStepDto } from './create-trial-step.dto';

export class CreateLabTrialDto {
  @IsNotEmpty()
  @IsUUID()
  customer_id: string;

  @IsNotEmpty()
  @IsUUID()
  weaver_id: string;

  @IsNotEmpty()
  @IsUUID()
  quality_id: string;

  @IsNotEmpty()
  @IsUUID()
  color_id: string;

  @IsNotEmpty()
  @IsString()
  target_color: string;

  @IsOptional()
  @IsString()
  color_density_percent?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTrialStepDto)
  steps?: CreateTrialStepDto[];
}
