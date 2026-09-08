import { Controller, Get, Post, Put, Body, Param, Query, Delete, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ProgramsService } from './programs.service';
import { CreateProgramDto } from './dto/create-program.dto';
import { CreateProgramDirectDto } from './dto/create-program-direct.dto';
import { ProgramsQueryDto } from './dto/programs-query.dto';
import { UpdateProgramRecipeDto } from './dto/update-program-recipe.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('programs')
export class ProgramsController {
  constructor(private readonly programsService: ProgramsService) {}

  @Post('direct')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER')
  createDirect(@Body() createProgramDirectDto: CreateProgramDirectDto, @CurrentUser() user: any) {
    return this.programsService.createProgramDirect(createProgramDirectDto, user.userId);
  }

  @Post()
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER')
  create(@Body() createProgramDto: CreateProgramDto, @CurrentUser() user: any) {
    return this.programsService.createProgram(createProgramDto, user.userId);
  }

  @Get()
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'GATE_CLERK', 'MACHINE_OPERATOR')
  findAll(@Query() query: ProgramsQueryDto) {
    if (query.all === 'true' || query.all === (true as any)) {
      return this.programsService.findAll(query);
    }
    return this.programsService.findAll({
      page: query.page || 1,
      pageSize: query.pageSize || 25,
      ...query,
    });
  }

  @Get(':id')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'GATE_CLERK', 'MACHINE_OPERATOR')
  findOne(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.programsService.findOne(id);
  }

  @Get(':id/effective-recipe')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'GATE_CLERK', 'MACHINE_OPERATOR')
  getEffectiveRecipe(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.programsService.getEffectiveRecipe(id);
  }

  @Put(':id/custom-recipe')
  @Roles('MILL_MASTER')
  updateCustomRecipe(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateProgramRecipeDto,
    @CurrentUser() user: any,
  ) {
    return this.programsService.updateProgramRecipeInstance(id, dto, user.userId, user.role);
  }

  @Delete(':id/custom-recipe')
  @Roles('MILL_MASTER')
  revertCustomRecipe(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: any,
  ) {
    return this.programsService.revertProgramRecipeInstance(id, user.userId, user.role);
  }

  @Get(':id/history')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'GATE_CLERK', 'MACHINE_OPERATOR')
  getHistory(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.programsService.getProgramHistory(id);
  }

  @Delete(':id')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER')
  remove(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @CurrentUser() user: any) {
    return this.programsService.removeProgram(id, user.userId);
  }
}

