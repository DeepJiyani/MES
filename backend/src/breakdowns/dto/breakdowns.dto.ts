import { IsString, IsUUID, IsOptional } from 'class-validator';

export class ReportBreakdownDto {
  @IsUUID()
  machine_id: string;

  @IsUUID()
  program_step_id: string;

  @IsString()
  breakdown_type: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class RerouteDto {
  @IsOptional()
  @IsString()
  reroute_type?: 'MACHINE_ONLY' | 'WHOLE_PROCESS';

  @IsUUID()
  backup_machine_id: string;

  @IsOptional()
  @IsUUID()
  new_recipe_id?: string;
}
