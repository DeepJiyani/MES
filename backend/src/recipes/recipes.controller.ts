import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { RecipesService } from './recipes.service';
import { ApproveTrialDto } from './dto/approve-trial.dto';
import { RejectTrialDto } from './dto/reject-trial.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class RecipesController {
  constructor(private readonly service: RecipesService) {}

  @Post('lab-trials/:id/approve')
  @Roles('MILL_MASTER')
  approveTrial(@Param('id') id: string, @Body() dto: ApproveTrialDto, @CurrentUser() user: any) {
    return this.service.approveTrial(id, dto, user.userId);
  }

  @Post('lab-trials/:id/reject')
  @Roles('MILL_MASTER')
  rejectTrial(@Param('id') id: string, @Body() dto: RejectTrialDto, @CurrentUser() user: any) {
    return this.service.rejectTrial(id, dto, user.userId);
  }

  @Get('recipes')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR', 'DISPATCH_BILLING')
  findAllRecipes() {
    return this.service.findAllRecipes();
  }

  @Get('recipes/:id')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR', 'DISPATCH_BILLING')
  findOneRecipe(@Param('id') id: string) {
    return this.service.findOneRecipe(id);
  }
}
