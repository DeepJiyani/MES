import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { InwardService } from './inward.service';
import { CreateInwardLotDto } from './dto/create-inward-lot.dto';
import { CreateInwardPieceDto } from './dto/create-inward-piece.dto';
import { CreateShadeSplitDto } from './dto/create-shade-split.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('inward-lots')
export class InwardController {
  constructor(private readonly service: InwardService) {}

  @Post()
  @Roles('MILL_MASTER', 'GATE_CLERK')
  createLot(@Body() createDto: CreateInwardLotDto, @CurrentUser() user: any) {
    return this.service.createLot(createDto, user.userId);
  }

  @Get()
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'DISPATCH_BILLING')
  findAllLots() {
    return this.service.findAllLots();
  }

  @Get(':id')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'DISPATCH_BILLING')
  findOneLot(@Param('id') id: string) {
    return this.service.findOneLot(id);
  }

  @Post(':id/pieces')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  addPiece(@Param('id') id: string, @Body() createDto: CreateInwardPieceDto, @CurrentUser() user: any) {
    return this.service.addPiece(id, createDto, user.userId);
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

  @Get(':id/shade-splits')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER')
  findShadeSplitsForLot(@Param('id') id: string) {
    return this.service.findShadeSplitsForLot(id);
  }
}
