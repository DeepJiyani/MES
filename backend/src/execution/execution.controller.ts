import { Controller, Post, Param, Body, UseGuards, Get, Query } from '@nestjs/common';
import { ExecutionService } from './execution.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { CompleteExecutionDto } from './dto/complete-execution.dto';

@Controller('executions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ExecutionController {
  constructor(private readonly executionService: ExecutionService) {}

  @Post(':id/start')
  @Roles('MILL_MASTER', 'MACHINE_OPERATOR')
  async startStep(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.executionService.startStep(id, user.userId, user.role);
  }

  @Post(':id/resume')
  @Roles('MILL_MASTER', 'MACHINE_OPERATOR')
  async resumeStep(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.executionService.resumeStep(id, user.userId, user.role);
  }

  @Post(':id/complete')
  @Roles('MILL_MASTER', 'MACHINE_OPERATOR')
  async completeStep(
    @Param('id') id: string,
    @Body() dto: CompleteExecutionDto,
    @CurrentUser() user: any,
  ) {
    return this.executionService.completeStep(id, user.userId, user.role, dto);
  }

  @Get()
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR', 'LAB_ASSISTANT', 'DISPATCH_BILLING')
  async listExecutions(
    @Query('program_step_id') program_step_id?: string,
    @Query('status') status?: string,
  ) {
    return this.executionService.listExecutions({ program_step_id, status });
  }

  @Get(':id')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR', 'LAB_ASSISTANT', 'DISPATCH_BILLING')
  async getExecution(@Param('id') id: string) {
    return this.executionService.getExecution(id);
  }
}
