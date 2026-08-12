import { IsString, IsNotEmpty, IsUUID } from 'class-validator';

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

  @IsNotEmpty()
  @IsString()
  color_density_percent: string;
}
