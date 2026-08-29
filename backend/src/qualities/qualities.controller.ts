import { Controller, Get, Post, Body, Put, Patch, Delete, Param, UseGuards } from '@nestjs/common';
import { QualitysService } from './qualities.service';
import { CreateQualityDto } from './dto/create-quality.dto';
import { UpdateQualityDto } from './dto/update-quality.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('qualities')
export class QualitysController {
  constructor(private readonly service: QualitysService) {}

  @Post()
  @Roles('MILL_MASTER')
  create(@Body() createDto: CreateQualityDto, @CurrentUser() user: any) {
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
  update(@Param('id') id: string, @Body() updateDto: UpdateQualityDto, @CurrentUser() user: any) {
    return this.service.update(id, updateDto, user.userId);
  }

  @Patch(':id/deactivate')
  @Roles('MILL_MASTER')
  deactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deactivate(id, user.userId);
  }

  @Patch(':id/reactivate')
  @Roles('MILL_MASTER')
  reactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.reactivate(id, user.userId);
  }

  @Delete(':id')
  @Roles('MILL_MASTER')
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.remove(id, user.userId);
  }
}
