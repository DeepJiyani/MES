import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { LabService } from './lab.service';
import { CreateLabTrialDto } from './dto/create-lab-trial.dto';
import { UpdateLabTrialDto } from './dto/update-lab-trial.dto';
import { CreateTrialStepDto } from './dto/create-trial-step.dto';
import { UpdateTrialStepDto } from './dto/update-trial-step.dto';
import { ReorderTrialStepsDto } from './dto/reorder-trial-steps.dto';
import { CreateStepChemicalDto } from './dto/create-step-chemical.dto';
import { CreateStepColorDto } from './dto/create-step-color.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('lab-trials')
export class LabController {
  constructor(private readonly service: LabService) {}

  @Post()
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  createTrial(@Body() createDto: CreateLabTrialDto, @CurrentUser() user: any) {
    return this.service.createTrial(createDto, user.userId, user.role);
  }

  @Get()
  @Roles('MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findAllTrials(@Query() query: PaginationQueryDto) {
    return this.service.findAllTrials(query);
  }

  @Get(':id')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findOneTrial(@Param('id') id: string) {
    return this.service.findOneTrial(id);
  }

  @Put(':id')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  updateTrial(@Param('id') id: string, @Body() updateDto: UpdateLabTrialDto, @CurrentUser() user: any) {
    return this.service.updateTrial(id, updateDto, user.userId, user.role);
  }

  @Post(':id/steps')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  addStep(@Param('id') id: string, @Body() createDto: CreateTrialStepDto, @CurrentUser() user: any) {
    return this.service.addStep(id, createDto, user.userId, user.role);
  }

  @Put(':trialId/steps/reorder')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  reorderSteps(
    @Param('trialId') trialId: string,
    @Body() dto: ReorderTrialStepsDto,
    @CurrentUser() user: any
  ) {
    return this.service.reorderSteps(trialId, dto.step_ids, user.userId, user.role);
  }

  @Put(':trialId/steps/:stepId')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  updateStep(
    @Param('trialId') trialId: string,
    @Param('stepId') stepId: string,
    @Body() updateDto: UpdateTrialStepDto,
    @CurrentUser() user: any
  ) {
    return this.service.updateStep(trialId, stepId, updateDto, user.userId, user.role);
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
    return this.service.addChemicalToStep(trialId, stepId, createDto, user.userId, user.role);
  }

  @Delete(':trialId/steps/:stepId/chemicals/:chemicalId')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  removeChemicalFromStep(
    @Param('trialId') trialId: string,
    @Param('stepId') stepId: string,
    @Param('chemicalId') chemicalId: string,
    @CurrentUser() user: any
  ) {
    return this.service.removeChemicalFromStep(trialId, stepId, chemicalId, user.userId, user.role);
  }

  @Post(':trialId/steps/:stepId/colors')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  addColorToStep(
    @Param('trialId') trialId: string,
    @Param('stepId') stepId: string,
    @Body() createDto: CreateStepColorDto,
    @CurrentUser() user: any
  ) {
    return this.service.addColorToStep(trialId, stepId, createDto, user.userId, user.role);
  }

  @Delete(':trialId/steps/:stepId/colors/:colorRowId')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  removeColorFromStep(
    @Param('trialId') trialId: string,
    @Param('stepId') stepId: string,
    @Param('colorRowId') colorRowId: string,
    @CurrentUser() user: any
  ) {
    return this.service.removeColorFromStep(trialId, stepId, colorRowId, user.userId, user.role);
  }

  @Delete(':trialId/steps/:stepId')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  removeStep(@Param('trialId') trialId: string, @Param('stepId') stepId: string, @CurrentUser() user: any) {
    return this.service.removeStep(trialId, stepId, user.userId, user.role);
  }

  @Post(':id/submit-for-approval')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  submitForApproval(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.submitForApproval(id, user.userId);
  }

  @Post(':id/submit')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  submitTrial(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.submitForApproval(id, user.userId);
  }

  @Post(':id/resubmit')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  resubmitTrial(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.submitForApproval(id, user.userId);
  }

  @Post(':id/duplicate')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  duplicateTrial(@Param('id') id: string, @Body() dto: any, @CurrentUser() user: any) {
    return this.service.duplicateTrial(id, dto, user.userId);
  }

  @Delete(':id')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  deleteTrial(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deleteTrial(id, user.userId);
  }
}
