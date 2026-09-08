import { IsArray, IsOptional, ArrayNotEmpty } from 'class-validator';

export class UpdateProgramRecipeDto {
  @IsArray()
  @ArrayNotEmpty()
  processes: any[];

  @IsOptional()
  @IsArray()
  modified_parameters?: any[];
}
