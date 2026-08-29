import { IsString, IsNotEmpty, IsOptional, MaxLength } from 'class-validator';

export class CreateParameterDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(128)
  name: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(32)
  unit: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  dataType?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

