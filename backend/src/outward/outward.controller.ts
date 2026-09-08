import { Controller, Post, Get, Param, Body, UseGuards, ValidationPipe } from '@nestjs/common';
import { OutwardService } from './outward.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { ImportOutwardLotsDto } from './dto/import-outward-lots.dto';

@Controller('outward')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OutwardController {
  constructor(private readonly outwardService: OutwardService) {}

  @Post('import-lots')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'PRODUCTION_PLANNER')
  async importOutwardLots(
    @Body(new ValidationPipe({ transform: true })) dto: ImportOutwardLotsDto,
    @CurrentUser() user: any,
  ) {
    return this.outwardService.importOutwardLots(dto, user.userId);
  }

  @Get('lot-transactions/:lotId')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'PRODUCTION_PLANNER', 'LAB_ASSISTANT', 'MACHINE_OPERATOR', 'HR_ADMIN')
  async getOutwardTransactionsForLot(@Param('lotId') lotId: string) {
    return this.outwardService.getOutwardTransactionsForLot(lotId);
  }
}
