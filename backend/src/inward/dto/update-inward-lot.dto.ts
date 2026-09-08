import { IsString, IsOptional } from 'class-validator';

export class UpdateInwardLotDto {
  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  lot_number?: string;

  @IsOptional()
  @IsString()
  challan_number?: string;
}
