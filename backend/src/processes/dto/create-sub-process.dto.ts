import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class CreateSubProcessDto {
  @IsString()
  @IsNotEmpty()
  sub_process_name: string;

  @IsOptional()
  @IsString()
  description?: string;
}
