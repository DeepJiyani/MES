import { Controller, Post, Param, Body, UseGuards, Get, Query } from '@nestjs/common';
import { QcService } from './qc.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateQcDto } from './dto/create-qc.dto';

@Controller('qc')
@UseGuards(JwtAuthGuard, RolesGuard)
export class QcController {
  constructor(private readonly qcService: QcService) {}

  @Post()
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER')
  async createQcRecord(
    @Body() dto: CreateQcDto,
    @CurrentUser() user: any,
  ) {
    return this.qcService.createQcRecord(dto, user.userId);
  }

  @Post(':id/release')
  @Roles('MILL_MASTER')
  async releaseQcHold(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.qcService.releaseQcHold(id, user.userId);
  }

  @Get()
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR', 'LAB_ASSISTANT', 'DISPATCH_BILLING')
  async listQcRecords(
    @Query('program_id') program_id?: string,
    @Query('status') status?: string,
  ) {
    return this.qcService.listQcRecords({ program_id, status });
  }

  @Get('defect-types')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR', 'LAB_ASSISTANT', 'DISPATCH_BILLING')
  async listDefectTypes() {
    return this.qcService.findAllDefectTypes();
  }

  @Post('defect-types')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER')
  async createDefectType(
    @Body() body: { type_name: string },
    @CurrentUser() user: any,
  ) {
    return this.qcService.createDefectType(body.type_name, user?.userId);
  }

  @Get(':id')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR', 'LAB_ASSISTANT')
  async getQcRecord(@Param('id') id: string) {
    return this.qcService.getQcRecord(id);
  }
}
