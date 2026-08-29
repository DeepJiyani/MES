import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CompleteExecutionDto {
  @IsOptional()
  @IsNumber()
  actual_temperature?: number;

  @IsOptional()
  @IsNumber()
  actual_speed?: number;

  @IsNumber()
  @Min(0.01)
  input_meters: number;

  @IsNumber()
  @Min(0.01)
  output_meters: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
