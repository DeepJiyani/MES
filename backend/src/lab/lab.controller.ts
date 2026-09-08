import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards, UseInterceptors, UploadedFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { LabService } from './lab.service';
import { LabOperationsService } from './lab-operations.service';
import { LabAttachmentsService } from './lab-attachments.service';
import { CreateLabTrialDto } from './dto/create-lab-trial.dto';
import { UpdateLabTrialDto } from './dto/update-lab-trial.dto';
import { CreateTrialStepDto } from './dto/create-trial-step.dto';
import { UpdateTrialStepDto } from './dto/update-trial-step.dto';
import { ReorderTrialStepsDto } from './dto/reorder-trial-steps.dto';
import { CreateStepChemicalDto } from './dto/create-step-chemical.dto';
import { CreateStepColorDto } from './dto/create-step-color.dto';
import { CreateTrialProcessDto } from './dto/create-trial-process.dto';
import { UpdateTrialProcessDto } from './dto/update-trial-process.dto';
import { ReorderTrialProcessesDto } from './dto/reorder-trial-processes.dto';
import { CreateOperationDto } from './dto/create-operation.dto';
import { UpdateOperationDto } from './dto/update-operation.dto';
import { ReorderOperationsDto } from './dto/reorder-operations.dto';
import { CreateInstructionDto } from './dto/create-instruction.dto';
import { UpdateInstructionDto } from './dto/update-instruction.dto';
import { ReorderInstructionsDto } from './dto/reorder-instructions.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('lab-trials')
export class LabController {
  constructor(
    private readonly service: LabService,
    private readonly operationsService: LabOperationsService,
    private readonly attachmentsService: LabAttachmentsService,
  ) {}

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

  // =========================================================================
  // V2 Process Hierarchy Endpoints (Process -> Operations -> Instructions)
  // =========================================================================

  // --- Main Processes ---
  @Get(':id/processes')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findAllProcessesWithNested(@Param('id') id: string) {
    return this.operationsService.findAllWithNested(id);
  }

  @Post(':id/processes')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  createTrialProcess(
    @Param('id') id: string,
    @Body() dto: CreateTrialProcessDto,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.createTrialProcess(id, dto, user.userId);
  }

  @Put(':id/processes/reorder')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  reorderTrialProcesses(
    @Param('id') id: string,
    @Body() dto: ReorderTrialProcessesDto,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.reorderTrialProcesses(id, dto.process_ids, user.userId);
  }

  @Put(':id/processes/:procId')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  updateTrialProcess(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @Body() dto: UpdateTrialProcessDto,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.updateTrialProcess(id, procId, dto, user.userId);
  }

  @Delete(':id/processes/:procId')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  deleteTrialProcess(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.deleteTrialProcess(id, procId, user.userId);
  }

  @Post(':id/processes/:procId/duplicate')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  duplicateTrialProcess(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.duplicateTrialProcess(id, procId, user.userId);
  }

  // --- Operations ---
  @Post(':id/processes/:procId/operations')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  createOperation(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @Body() dto: CreateOperationDto,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.createOperation(id, procId, dto, user.userId);
  }

  @Put(':id/processes/:procId/operations/reorder')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  reorderOperations(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @Body() dto: ReorderOperationsDto,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.reorderOperations(id, procId, dto.operation_ids, user.userId);
  }

  @Put(':id/processes/:procId/operations/:opId')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  updateOperation(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @Param('opId') opId: string,
    @Body() dto: UpdateOperationDto,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.updateOperation(id, procId, opId, dto, user.userId);
  }

  @Delete(':id/processes/:procId/operations/:opId')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  deleteOperation(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @Param('opId') opId: string,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.deleteOperation(id, procId, opId, user.userId);
  }

  @Post(':id/processes/:procId/operations/:opId/duplicate')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  duplicateOperation(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @Param('opId') opId: string,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.duplicateOperation(id, procId, opId, user.userId);
  }

  // --- Instructions ---
  @Post(':id/processes/:procId/operations/:opId/instructions')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  createInstruction(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @Param('opId') opId: string,
    @Body() dto: CreateInstructionDto,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.createInstruction(id, procId, opId, dto, user.userId);
  }

  @Put(':id/processes/:procId/operations/:opId/instructions/reorder')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  reorderInstructions(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @Param('opId') opId: string,
    @Body() dto: ReorderInstructionsDto,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.reorderInstructions(id, procId, opId, dto.instruction_ids, user.userId);
  }

  @Put(':id/processes/:procId/operations/:opId/instructions/:instId')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  updateInstruction(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @Param('opId') opId: string,
    @Param('instId') instId: string,
    @Body() dto: UpdateInstructionDto,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.updateInstruction(id, procId, opId, instId, dto, user.userId);
  }

  @Delete(':id/processes/:procId/operations/:opId/instructions/:instId')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  deleteInstruction(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @Param('opId') opId: string,
    @Param('instId') instId: string,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.deleteInstruction(id, procId, opId, instId, user.userId);
  }

  @Post(':id/processes/:procId/operations/:opId/instructions/:instId/duplicate')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  duplicateInstruction(
    @Param('id') id: string,
    @Param('procId') procId: string,
    @Param('opId') opId: string,
    @Param('instId') instId: string,
    @CurrentUser() user: any,
  ) {
    return this.operationsService.duplicateInstruction(id, procId, opId, instId, user.userId);
  }

  // =========================================================================
  // Trial-Level Attachments Endpoints (Images / Scans / PDFs)
  // =========================================================================

  @Get(':id/attachments')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findAttachments(@Param('id') id: string) {
    return this.attachmentsService.findAttachments(id);
  }

  @Post(':id/attachments')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
    }),
  )
  createAttachment(
    @Param('id') id: string,
    @UploadedFile() file: any,
    @CurrentUser() user: any,
  ) {
    return this.attachmentsService.createAttachment(
      id,
      file,
      user.userId,
      user.role,
    );
  }

  @Delete(':id/attachments/:attachmentId')
  @Roles('MILL_MASTER', 'LAB_ASSISTANT')
  deleteAttachment(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @CurrentUser() user: any,
  ) {
    return this.attachmentsService.deleteAttachment(
      id,
      attachmentId,
      user.userId,
      user.role,
    );
  }
}

