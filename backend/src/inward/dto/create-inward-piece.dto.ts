import { IsString, IsNotEmpty } from 'class-validator';

export class CreateInwardPieceDto {
  @IsNotEmpty()
  @IsString()
  piece_number: string;

  @IsNotEmpty()
  @IsString()
  gross_weight_kg: string;

  @IsNotEmpty()
  @IsString()
  tare_weight_kg: string;

  @IsNotEmpty()
  @IsString()
  measured_length_m: string;
}
