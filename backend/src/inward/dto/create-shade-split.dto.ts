import { IsString, IsNotEmpty, IsUUID } from 'class-validator';

export class CreateShadeSplitDto {
  @IsNotEmpty()
  @IsUUID()
  color_id: string;

  @IsNotEmpty()
  @IsString()
  allocated_meters: string;
}
