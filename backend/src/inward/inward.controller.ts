import { Controller, Get, Post, Put, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { InwardService } from './inward.service';
import { CreateInwardLotDto } from './dto/create-inward-lot.dto';
import { CreateMultipleInwardLotsDto } from './dto/create-multiple-inward-lots.dto';
import { CreateInwardPieceDto } from './dto/create-inward-piece.dto';
import { UpdateInwardPieceDto } from './dto/update-inward-piece.dto';
import { SavePiecesBatchDto } from './dto/save-pieces-batch.dto';
import { CreateShadeSplitDto } from './dto/create-shade-split.dto';
import { ImportExcelLotsDto } from './dto/import-excel-lots.dto';
import { UpdateInwardLotDto } from './dto/update-inward-lot.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';

import { UpdateShadeSplitDto } from './dto/update-shade-split.dto';
import { InwardQueryDto } from './dto/inward-query.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('inward-lots')
export class InwardController {
  constructor(private readonly service: InwardService) {}

  @Post()
  @Roles('MILL_MASTER', 'GATE_CLERK')
  createLot(@Body() createDto: CreateInwardLotDto, @CurrentUser() user: any) {
    return this.service.createLot(createDto, user.userId);
  }

  @Post('bulk')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  createMultipleLots(@Body() createDto: CreateMultipleInwardLotsDto, @CurrentUser() user: any) {
    return this.service.createMultipleLots(createDto, user.userId);
  }

  @Post('import')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  importExcelLots(@Body() importDto: ImportExcelLotsDto, @CurrentUser() user: any) {
    return this.service.importExcelLots(importDto, user.userId);
  }

  @Get()
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findAllLots(@Query() query: InwardQueryDto) {
    return this.service.findAllLots(query);
  }

  @Get(':id')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findOneLot(@Param('id') id: string) {
    return this.service.findOneLot(id);
  }

  @Get(':id/available-rolls')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  getAvailableRolls(@Param('id') id: string) {
    return this.service.getAvailableRolls(id);
  }

  @Post(':id/pieces')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  addPiece(@Param('id') id: string, @Body() createDto: CreateInwardPieceDto, @CurrentUser() user: any) {
    return this.service.addPiece(id, createDto, user.userId);
  }

  @Post(':id/pieces/batch')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  savePiecesBatch(@Param('id') id: string, @Body() batchDto: SavePiecesBatchDto, @CurrentUser() user: any) {
    return this.service.savePiecesBatch(id, batchDto, user.userId);
  }

  @Put(':id/pieces/:pieceId')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  updatePiece(
    @Param('id') id: string,
    @Param('pieceId') pieceId: string,
    @Body() updateDto: UpdateInwardPieceDto,
    @CurrentUser() user: any
  ) {
    return this.service.updatePiece(id, pieceId, updateDto, user.userId);
  }

  @Delete(':id/pieces/:pieceId')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  deletePiece(
    @Param('id') id: string,
    @Param('pieceId') pieceId: string,
    @CurrentUser() user: any
  ) {
    return this.service.deletePiece(id, pieceId, user.userId);
  }

  @Get(':id/pieces')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'PRODUCTION_PLANNER')
  findPiecesForLot(@Param('id') id: string) {
    return this.service.findPiecesForLot(id);
  }

  @Post(':id/shade-splits')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  createShadeSplit(@Param('id') id: string, @Body() createDto: CreateShadeSplitDto, @CurrentUser() user: any) {
    return this.service.createShadeSplit(id, createDto, user.userId);
  }

  @Put(':id/shade-splits/:splitId')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  updateShadeSplit(
    @Param('id') id: string,
    @Param('splitId') splitId: string,
    @Body() updateDto: UpdateShadeSplitDto,
    @CurrentUser() user: any
  ) {
    return this.service.updateShadeSplit(id, splitId, updateDto, user.userId);
  }

  @Delete(':id/shade-splits/:splitId')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  deleteShadeSplit(
    @Param('id') id: string,
    @Param('splitId') splitId: string,
    @CurrentUser() user: any
  ) {
    return this.service.deleteShadeSplit(id, splitId, user.userId);
  }

  @Get(':id/shade-splits')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findShadeSplitsForLot(@Param('id') id: string) {
    return this.service.findShadeSplitsForLot(id);
  }

  @Patch(':id')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  updateLot(
    @Param('id') id: string,
    @Body() updateDto: UpdateInwardLotDto,
    @CurrentUser() user: any
  ) {
    return this.service.updateLot(id, updateDto, user.userId);
  }

  @Delete(':id')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  removeLot(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.removeLot(id, user.userId);
  }
}
