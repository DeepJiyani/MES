import { Controller, Get, Post, Body, Put, Patch, Param, UseGuards } from '@nestjs/common';
import { ProcesssService } from './processes.service';
import { CreateProcessDto } from './dto/create-process.dto';
import { UpdateProcessDto } from './dto/update-process.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('processes')
export class ProcesssController {
  constructor(private readonly service: ProcesssService) {}

  @Post()
  @Roles('MILL_MASTER')
  create(@Body() createDto: CreateProcessDto, @CurrentUser() user: any) {
    return this.service.create(createDto, user.userId);
  }

  @Get()
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'DISPATCH_BILLING', 'HR_ADMIN')
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'DISPATCH_BILLING', 'HR_ADMIN')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Put(':id')
  @Roles('MILL_MASTER')
  update(@Param('id') id: string, @Body() updateDto: UpdateProcessDto, @CurrentUser() user: any) {
    return this.service.update(id, updateDto, user.userId);
  }

  @Patch(':id/deactivate')
  @Roles('MILL_MASTER')
  deactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deactivate(id, user.userId);
  }
}
