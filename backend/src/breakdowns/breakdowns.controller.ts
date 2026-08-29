import { Controller, Post, Param, Body, UseGuards, Get, Query } from '@nestjs/common';
import { BreakdownsService } from './breakdowns.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { ReportBreakdownDto, RerouteDto } from './dto/breakdowns.dto';

@Controller('breakdowns')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BreakdownsController {
  constructor(private readonly breakdownsService: BreakdownsService) {}

  @Post()
  @Roles('MILL_MASTER', 'MACHINE_OPERATOR')
  async reportBreakdown(
    @Body() dto: ReportBreakdownDto,
    @CurrentUser() user: any,
  ) {
    return this.breakdownsService.reportBreakdown(dto, user.userId, user.role);
  }

  @Post(':id/reroute')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER')
  async reroute(
    @Param('id') id: string,
    @Body() dto: RerouteDto,
    @CurrentUser() user: any,
  ) {
    return this.breakdownsService.reroute(id, dto, user.userId);
  }

  @Post(':id/resolve')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER')
  async resolve(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.breakdownsService.resolve(id, user.userId);
  }

  @Get()
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR')
  async listBreakdowns(
    @Query('machine_id') machine_id?: string,
    @Query('status') status?: string,
  ) {
    return this.breakdownsService.listBreakdowns({ machine_id, status });
  }
}
