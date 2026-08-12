import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { LabService } from './lab.service';
import { CreateLabTrialDto } from './dto/create-lab-trial.dto';
import { UpdateLabTrialDto } from './dto/update-lab-trial.dto';
import { CreateTrialStepDto } from './dto/create-trial-step.dto';
import { CreateStepChemicalDto } from './dto/create-step-chemical.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('lab-trials')
export class LabController {
  constructor(private readonly service: LabService) {}

  @Post()
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  createTrial(@Body() createDto: CreateLabTrialDto, @CurrentUser() user: any) {
    return this.service.createTrial(createDto, user.userId);
  }

  @Get()
  @Roles('MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findAllTrials() {
    return this.service.findAllTrials();
  }

  @Get(':id')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findOneTrial(@Param('id') id: string) {
    return this.service.findOneTrial(id);
  }

  @Put(':id')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  updateTrial(@Param('id') id: string, @Body() updateDto: UpdateLabTrialDto, @CurrentUser() user: any) {
    return this.service.updateTrial(id, updateDto, user.userId);
  }

  @Post(':id/steps')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  addStep(@Param('id') id: string, @Body() createDto: CreateTrialStepDto, @CurrentUser() user: any) {
    return this.service.addStep(id, createDto, user.userId);
  }

  @Get(':id/steps')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findStepsForTrial(@Param('id') id: string) {
    return this.service.findStepsForTrial(id);
  }

  @Post(':trialId/steps/:stepId/chemicals')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  addChemicalToStep(
    @Param('trialId') trialId: string,
    @Param('stepId') stepId: string,
    @Body() createDto: CreateStepChemicalDto,
    @CurrentUser() user: any
  ) {
    return this.service.addChemicalToStep(trialId, stepId, createDto, user.userId);
  }

  @Delete(':trialId/steps/:stepId')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  removeStep(@Param('trialId') trialId: string, @Param('stepId') stepId: string, @CurrentUser() user: any) {
    return this.service.removeStep(trialId, stepId, user.userId);
  }
}
