import { IsString, IsNotEmpty, IsUUID, IsOptional, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateTrialStepDto } from './create-trial-step.dto';

export class CreateLabTrialDto {
  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsUUID()
  weaver_id?: string;

  @IsNotEmpty({ message: 'Fabric quality is required' })
  @IsUUID()
  quality_id: string;

  @IsOptional()
  @IsUUID()
  color_id?: string;

  @IsOptional()
  @IsString()
  target_color?: string;

  @IsOptional()
  @IsString()
  color_density_percent?: string;

  @IsOptional()
  @IsString()
  gsm?: string;

  @IsOptional()
  @IsString()
  glm?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTrialStepDto)
  steps?: CreateTrialStepDto[];
}
