import { IsString, IsNotEmpty, IsUUID, IsIn } from 'class-validator';

export class CreateStepChemicalDto {
  @IsNotEmpty()
  @IsUUID()
  chemical_id: string;

  @IsNotEmpty()
  @IsString()
  dosage: string;

  @IsNotEmpty()
  @IsString()
  @IsIn(['g/L', '%', 'kg', 'mL'])
  unit: string;
}
