import { IsNotEmpty, IsString, IsOptional, MaxLength } from 'class-validator';

export class CreateQualityRatingDto {
  @IsNotEmpty({ message: 'Quality rating name cannot be empty' })
  @IsString()
  @MaxLength(32, { message: 'Quality rating name must be 32 characters or fewer' })
  rating_name: string;

  @IsOptional()
  @IsString()
  description?: string;
}

