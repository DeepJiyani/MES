import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { PlanningService } from './planning.service';
import { AllocateMachineDto } from './dto/allocate-machine.dto';
import { DeallocateMachineDto } from './dto/deallocate-machine.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('planning')
export class PlanningController {
  constructor(private readonly planningService: PlanningService) {}

  @Get('kanban')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'MACHINE_OPERATOR')
  getKanbanState() {
    return this.planningService.getKanbanState();
  }

  @Post('allocate')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER')
  allocateMachine(@Body() allocateMachineDto: AllocateMachineDto, @CurrentUser() user: any) {
    return this.planningService.allocateMachine(allocateMachineDto, user.userId);
  }

  @Post('deallocate')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER')
  deallocateMachine(@Body() deallocateMachineDto: DeallocateMachineDto, @CurrentUser() user: any) {
    return this.planningService.deallocateMachine(deallocateMachineDto, user.userId);
  }
}
