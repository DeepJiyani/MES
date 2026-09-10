import { Controller, Get, Post, Body, Put, Patch, Delete, Param, Query, UseGuards } from '@nestjs/common';
import { WeaversService } from './weavers.service';
import { CreateWeaverDto } from './dto/create-weaver.dto';
import { UpdateWeaverDto } from './dto/update-weaver.dto';
import { CreateLoomTypeDto } from './dto/create-loom-type.dto';
import { CreateQualityRatingDto } from './dto/create-quality-rating.dto';
import { BulkImportWeaversDto } from './dto/bulk-import-weaver.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class WeaversController {
  constructor(private readonly service: WeaversService) {}

  @Get(['weavers/loom-types', 'loom-types'])
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findAllLoomTypes() {
    return this.service.findAllLoomTypes();
  }

  @Post(['weavers/loom-types', 'loom-types'])
  @Roles('MILL_MASTER', 'GATE_CLERK', 'PRODUCTION_PLANNER')
  createLoomType(@Body() createDto: CreateLoomTypeDto, @CurrentUser() user: any) {
    return this.service.createLoomType(createDto.type_name, createDto.description, user?.userId);
  }

  @Get(['weavers/quality-ratings', 'quality-ratings'])
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findAllQualityRatings() {
    return this.service.findAllQualityRatings();
  }

  @Post(['weavers/quality-ratings', 'quality-ratings'])
  @Roles('MILL_MASTER', 'GATE_CLERK', 'PRODUCTION_PLANNER')
  createQualityRating(@Body() createDto: CreateQualityRatingDto, @CurrentUser() user: any) {
    return this.service.createQualityRating(createDto.rating_name, createDto.description, user?.userId);
  }

  @Post('weavers')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  create(@Body() createDto: CreateWeaverDto, @CurrentUser() user: any) {
    return this.service.create(createDto, user.userId);
  }

  @Post('weavers/bulk-import')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  bulkImport(@Body() importDto: BulkImportWeaversDto, @CurrentUser() user: any) {
    return this.service.bulkImport(importDto, user.userId);
  }

  @Get('weavers')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findAll(@Query() query: PaginationQueryDto) {
    return this.service.findAll(query);
  }

  @Get('weavers/:id')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Put('weavers/:id')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  update(@Param('id') id: string, @Body() updateDto: UpdateWeaverDto, @CurrentUser() user: any) {
    return this.service.update(id, updateDto, user.userId);
  }

  @Patch('weavers/:id/deactivate')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  deactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deactivate(id, user.userId);
  }

  @Patch('weavers/:id/reactivate')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  reactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.reactivate(id, user.userId);
  }

  @Delete('weavers/:id')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.remove(id, user.userId);
  }
}
