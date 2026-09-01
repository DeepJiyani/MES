import { IsNotEmpty, IsString, IsOptional, MaxLength } from 'class-validator';

export class CreateLoomTypeDto {
  @IsNotEmpty({ message: 'Loom type name cannot be empty' })
  @IsString()
  @MaxLength(64, { message: 'Loom type name must be 64 characters or fewer' })
  type_name: string;

  @IsOptional()
  @IsString()
  description?: string;
}

