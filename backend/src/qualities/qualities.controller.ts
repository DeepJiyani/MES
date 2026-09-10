import { Controller, Get, Post, Body, Put, Patch, Delete, Param, Query, UseGuards } from '@nestjs/common';
import { QualitysService } from './qualities.service';
import { CreateQualityDto } from './dto/create-quality.dto';
import { UpdateQualityDto } from './dto/update-quality.dto';
import { CreateFabricTypeDto } from './dto/create-fabric-type.dto';
import { BulkImportQualitiesDto } from './dto/bulk-import-quality.dto';
import { QualitiesQueryDto } from './dto/qualities-query.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class QualitysController {
  constructor(private readonly service: QualitysService) {}

  @Get(['qualities/fabric-types', 'fabric-types'])
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findAllFabricTypes() {
    return this.service.findAllFabricTypes();
  }

  @Post(['qualities/fabric-types', 'fabric-types'])
  @Roles('MILL_MASTER', 'GATE_CLERK', 'PRODUCTION_PLANNER')
  createFabricType(@Body() createDto: CreateFabricTypeDto, @CurrentUser() user: any) {
    return this.service.createFabricType(createDto.type_name, createDto.description, user?.userId);
  }

  @Post('qualities')
  @Roles('MILL_MASTER')
  create(@Body() createDto: CreateQualityDto, @CurrentUser() user: any) {
    return this.service.create(createDto, user.userId);
  }

  @Post('qualities/bulk-import')
  @Roles('MILL_MASTER')
  bulkImport(@Body() importDto: BulkImportQualitiesDto, @CurrentUser() user: any) {
    return this.service.bulkImport(importDto, user.userId);
  }

  @Get('qualities')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findAll(@Query() query: QualitiesQueryDto) {
    return this.service.findAll(query);
  }

  @Get('qualities/:id')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Put('qualities/:id')
  @Roles('MILL_MASTER')
  update(@Param('id') id: string, @Body() updateDto: UpdateQualityDto, @CurrentUser() user: any) {
    return this.service.update(id, updateDto, user.userId);
  }

  @Patch('qualities/:id/deactivate')
  @Roles('MILL_MASTER')
  deactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deactivate(id, user.userId);
  }

  @Patch('qualities/:id/reactivate')
  @Roles('MILL_MASTER')
  reactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.reactivate(id, user.userId);
  }

  @Delete('qualities/:id')
  @Roles('MILL_MASTER')
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.remove(id, user.userId);
  }
}
