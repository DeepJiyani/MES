import { Controller, Get, Post, Body, Put, Patch, Delete, Param, Query, UseGuards } from '@nestjs/common';
import { MachinesService } from './machines.service';
import { CreateMachineDto } from './dto/create-machine.dto';
import { UpdateMachineDto } from './dto/update-machine.dto';
import { CreateMachineClassDto } from './dto/create-machine-class.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class MachinesController {
  constructor(private readonly service: MachinesService) {}

  @Get(['machines/classes', 'machine-classes'])
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'DISPATCH_BILLING', 'HR_ADMIN')
  findAllClasses() {
    return this.service.findAllClasses();
  }

  @Post(['machines/classes', 'machine-classes'])
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER')
  createClass(@Body() createDto: CreateMachineClassDto, @CurrentUser() user: any) {
    return this.service.createClass(createDto.class_name, user?.userId);
  }

  @Post('machines')
  @Roles('MILL_MASTER')
  create(@Body() createDto: CreateMachineDto, @CurrentUser() user: any) {
    return this.service.create(createDto, user.userId);
  }

  @Get('machines')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'DISPATCH_BILLING', 'HR_ADMIN')
  findAll(@Query() query: PaginationQueryDto) {
    return this.service.findAll(query);
  }

  @Get('machines/:id')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'DISPATCH_BILLING', 'HR_ADMIN')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Put('machines/:id')
  @Roles('MILL_MASTER')
  update(@Param('id') id: string, @Body() updateDto: UpdateMachineDto, @CurrentUser() user: any) {
    return this.service.update(id, updateDto, user.userId);
  }

  @Patch('machines/:id/deactivate')
  @Roles('MILL_MASTER')
  deactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deactivate(id, user.userId);
  }

  @Patch('machines/:id/reactivate')
  @Roles('MILL_MASTER')
  reactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.reactivate(id, user.userId);
  }

  @Delete('machines/:id')
  @Roles('MILL_MASTER')
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.remove(id, user.userId);
  }
}
