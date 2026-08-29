import { Controller, Get, Post, Body, Param, Query, Delete, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ProgramsService } from './programs.service';
import { CreateProgramDto } from './dto/create-program.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('programs')
export class ProgramsController {
  constructor(private readonly programsService: ProgramsService) {}

  @Post()
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER')
  create(@Body() createProgramDto: CreateProgramDto, @CurrentUser() user: any) {
    return this.programsService.createProgram(createProgramDto, user.userId);
  }

  @Get()
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'GATE_CLERK', 'MACHINE_OPERATOR', 'DISPATCH_BILLING')
  findAll(@Query('status') status?: string, @Query('lot_id') lotId?: string, @Query('shade_split_id') shadeSplitId?: string) {
    return this.programsService.findAll({ status, lot_id: lotId, shade_split_id: shadeSplitId });
  }

  @Get(':id')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'GATE_CLERK', 'MACHINE_OPERATOR', 'DISPATCH_BILLING')
  findOne(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.programsService.findOne(id);
  }

  @Delete(':id')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER')
  remove(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @CurrentUser() user: any) {
    return this.programsService.removeProgram(id, user.userId);
  }
}
