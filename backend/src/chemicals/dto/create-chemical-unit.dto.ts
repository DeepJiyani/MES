import { IsNotEmpty, IsString, MaxLength, IsOptional } from 'class-validator';

export class CreateChemicalUnitDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(32)
  unit_name: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;
}
