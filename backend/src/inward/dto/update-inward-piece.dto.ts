import { IsString, IsOptional } from 'class-validator';

export class UpdateInwardPieceDto {
  @IsOptional()
  @IsString()
  piece_number?: string;

  @IsOptional()
  @IsString()
  gross_weight_kg?: string;

  @IsOptional()
  @IsString()
  tare_weight_kg?: string;

  @IsOptional()
  @IsString()
  measured_length_m?: string;
}
