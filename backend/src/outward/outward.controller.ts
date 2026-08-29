import { Controller, Post, Get, Param, Body, Query, UseGuards, ValidationPipe } from '@nestjs/common';
import { OutwardService } from './outward.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateOutwardBillDto } from './dto/outward.dto';

@Controller('outward')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OutwardController {
  constructor(private readonly outwardService: OutwardService) {}

  @Post()
  @Roles('MILL_MASTER', 'DISPATCH_BILLING')
  async createOutwardBill(
    @Body(new ValidationPipe({ transform: true })) dto: CreateOutwardBillDto,
    @CurrentUser() user: any,
  ) {
    return this.outwardService.createOutwardBill(dto, user.userId);
  }

  @Get()
  @Roles('MILL_MASTER', 'DISPATCH_BILLING', 'HR_ADMIN', 'PRODUCTION_PLANNER', 'GATE_CLERK')
  async getOutwardBills(
    @Query('lot_id') lotId?: string,
    @Query('customer_id') customerId?: string,
    @Query('dispatch_date') dispatchDate?: string,
  ) {
    return this.outwardService.getOutwardBills(lotId, customerId, dispatchDate);
  }

  @Get(':id')
  @Roles('MILL_MASTER', 'DISPATCH_BILLING', 'HR_ADMIN', 'PRODUCTION_PLANNER', 'GATE_CLERK')
  async getOutwardBillById(@Param('id') id: string) {
    return this.outwardService.getOutwardBillById(id);
  }
}
