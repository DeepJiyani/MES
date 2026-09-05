import { Controller, Post, Body, UseGuards, Get, Query } from '@nestjs/common';
import { StoreService } from './store.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { RequestChemicalDto, FulfillChemicalDto } from './dto/store.dto';
import { StoreTransactionsQueryDto } from './dto/store-transactions-query.dto';

@Controller('store')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StoreController {
  constructor(private readonly storeService: StoreService) {}

  @Get('pending')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'MACHINE_OPERATOR')
  async getPendingRequests() {
    return this.storeService.getPendingRequests();
  }

  @Get('transactions')
  @Roles('MILL_MASTER', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR', 'LAB_ASSISTANT', 'GATE_CLERK')
  async getTransactions(@Query() query: StoreTransactionsQueryDto) {
    return this.storeService.getTransactions(query);
  }

  @Post('request')
  @Roles('MILL_MASTER', 'MACHINE_OPERATOR')
  async requestChemical(
    @Body() dto: RequestChemicalDto,
    @CurrentUser() user: any,
  ) {
    return this.storeService.requestChemical(dto, user.userId);
  }

  @Post('fulfill')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  async fulfillChemical(
    @Body() dto: FulfillChemicalDto,
    @CurrentUser() user: any,
  ) {
    return this.storeService.fulfillChemical(dto, user.userId);
  }
}
