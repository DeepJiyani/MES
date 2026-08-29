import { IsString, IsUUID, IsNumber, Min } from 'class-validator';

export class RequestChemicalDto {
  @IsUUID()
  chemical_id: string;

  @IsNumber()
  @Min(0.01)
  quantity: number;

  @IsString()
  unit: string;

  @IsUUID()
  program_step_id: string;

  @IsUUID()
  execution_id: string;
}

export class FulfillChemicalDto {
  @IsUUID()
  chemical_id: string;

  @IsNumber()
  @Min(0.01)
  quantity: number;

  @IsString()
  unit: string;

  @IsUUID()
  program_step_id: string;

  @IsUUID()
  execution_id: string;
}
