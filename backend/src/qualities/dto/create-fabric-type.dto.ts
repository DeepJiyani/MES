import { IsNotEmpty, IsString, IsOptional, MaxLength } from 'class-validator';

export class CreateFabricTypeDto {
  @IsNotEmpty({ message: 'Fabric type name cannot be empty' })
  @IsString()
  @MaxLength(64, { message: 'Fabric type name must be 64 characters or fewer' })
  type_name: string;

  @IsOptional()
  @IsString()
  description?: string;
}

