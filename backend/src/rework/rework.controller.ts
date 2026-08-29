import { Controller, Post, Param, Body, UseGuards, Get, Query } from '@nestjs/common';
import { ReworkService } from './rework.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateReworkDto, ApproveReworkDto } from './dto/rework.dto';

@Controller('rework')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReworkController {
  constructor(private readonly reworkService: ReworkService) {}

  @Post()
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT')
  async createReworkRequest(
    @Body() dto: CreateReworkDto,
    @CurrentUser() user: any,
  ) {
    return this.reworkService.createReworkRequest(dto, user.userId);
  }

  @Post(':id/approve')
  @Roles('MILL_MASTER')
  async approveRework(
    @Param('id') id: string,
    @Body() dto: ApproveReworkDto,
    @CurrentUser() user: any,
  ) {
    return this.reworkService.approveRework(id, dto, user.userId);
  }

  @Post(':id/reject')
  @Roles('MILL_MASTER')
  async rejectRework(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.reworkService.rejectRework(id, user.userId);
  }

  @Get()
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR', 'LAB_ASSISTANT')
  async listReworkRequests(
    @Query('program_id') program_id?: string,
    @Query('status') status?: string,
  ) {
    return this.reworkService.listReworkRequests({ program_id, status });
  }
}
