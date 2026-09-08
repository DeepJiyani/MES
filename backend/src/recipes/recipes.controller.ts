import { Controller, Get, Post, Body, Param, Query, Patch, Delete, UseGuards } from '@nestjs/common';
import { RecipesService } from './recipes.service';
import { ApproveTrialDto } from './dto/approve-trial.dto';
import { RejectTrialDto } from './dto/reject-trial.dto';
import { DuplicateRecipeDto } from './dto/duplicate-recipe.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { RecipesQueryDto } from './dto/recipes-query.dto';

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
  @Roles('MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR')
  findAllRecipes(@Query() query: RecipesQueryDto) {
    return this.service.findAllRecipes(query);
  }

  @Get('recipes/:id')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR')
  findOneRecipe(@Param('id') id: string) {
    return this.service.findStepsForRecipe(id);
  }

  @Post('recipes/:id/duplicate')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  duplicateRecipe(@Param('id') id: string, @Body() dto: DuplicateRecipeDto, @CurrentUser() user: any) {
    return this.service.duplicateRecipe(id, dto, user.userId);
  }

  @Patch('recipes/:id/deactivate')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  deactivateRecipe(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deactivateRecipe(id, user.userId);
  }

  @Patch('recipes/:id/reactivate')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  reactivateRecipe(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.reactivateRecipe(id, user.userId);
  }

  @Delete('recipes/:id')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  removeRecipe(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.removeRecipe(id, user.userId);
  }
}
