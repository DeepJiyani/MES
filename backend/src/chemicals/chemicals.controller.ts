import { Controller, Get, Post, Body, Put, Patch, Delete, Param, Query, UseGuards } from '@nestjs/common';
import { ChemicalsService } from './chemicals.service';
import { CreateChemicalDto } from './dto/create-chemical.dto';
import { UpdateChemicalDto } from './dto/update-chemical.dto';
import { CreateChemicalUnitDto } from './dto/create-chemical-unit.dto';
import { BulkImportChemicalsDto } from './dto/bulk-import-chemical.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class ChemicalsController {
  constructor(private readonly service: ChemicalsService) {}

  @Get(['chemicals/units', 'chemical-units'])
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findAllUnits() {
    return this.service.findAllUnits();
  }

  @Post(['chemicals/units', 'chemical-units'])
  @Roles('MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  createUnit(@Body() createDto: CreateChemicalUnitDto, @CurrentUser() user: any) {
    return this.service.createUnit(createDto.unit_name, createDto.description, user?.userId);
  }

  @Post('chemicals')
  @Roles('MILL_MASTER')
  create(@Body() createDto: CreateChemicalDto, @CurrentUser() user: any) {
    return this.service.create(createDto, user.userId);
  }

  @Post('chemicals/bulk-import')
  @Roles('MILL_MASTER')
  bulkImport(@Body() importDto: BulkImportChemicalsDto, @CurrentUser() user: any) {
    return this.service.bulkImport(importDto, user.userId);
  }

  @Get('chemicals')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findAll(@Query() query: PaginationQueryDto) {
    return this.service.findAll(query);
  }

  @Get('chemicals/:id')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Put('chemicals/:id')
  @Roles('MILL_MASTER')
  update(@Param('id') id: string, @Body() updateDto: UpdateChemicalDto, @CurrentUser() user: any) {
    return this.service.update(id, updateDto, user.userId);
  }

  @Patch('chemicals/:id/deactivate')
  @Roles('MILL_MASTER')
  deactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deactivate(id, user.userId);
  }

  @Patch('chemicals/:id/reactivate')
  @Roles('MILL_MASTER')
  reactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.reactivate(id, user.userId);
  }

  @Delete('chemicals/:id')
  @Roles('MILL_MASTER')
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.remove(id, user.userId);
  }
}

