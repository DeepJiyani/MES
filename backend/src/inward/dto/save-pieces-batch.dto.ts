import { IsString, IsNotEmpty, IsArray, ValidateNested, ArrayMinSize } from 'class-validator';
import { Type } from 'class-transformer';

export class InwardPieceItemDto {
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

export class SavePiecesBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InwardPieceItemDto)
  pieces: InwardPieceItemDto[];
}
