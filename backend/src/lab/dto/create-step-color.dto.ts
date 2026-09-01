import { IsString, IsNotEmpty, IsUUID, MaxLength } from 'class-validator';

export class CreateStepColorDto {
  @IsNotEmpty()
  @IsUUID()
  color_id: string;

  @IsNotEmpty()
  @IsString()
  dosage: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(32)
  unit: string;
}
