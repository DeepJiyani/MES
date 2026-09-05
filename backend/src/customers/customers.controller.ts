import { Controller, Get, Post, Body, Put, Patch, Delete, Param, Query, UseGuards } from '@nestjs/common';
import { CustomersService } from './customers.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('customers')
export class CustomersController {
  constructor(private readonly service: CustomersService) {}

  @Post()
  @Roles('MILL_MASTER', 'GATE_CLERK')
  create(@Body() createDto: CreateCustomerDto, @CurrentUser() user: any) {
    return this.service.create(createDto, user.userId);
  }

  @Get()
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'DISPATCH_BILLING', 'HR_ADMIN')
  findAll(@Query() query: PaginationQueryDto) {
    return this.service.findAll(query);
  }

  @Get(':id')
  @Roles('MILL_MASTER', 'GATE_CLERK', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'DISPATCH_BILLING', 'HR_ADMIN')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Put(':id')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  update(@Param('id') id: string, @Body() updateDto: UpdateCustomerDto, @CurrentUser() user: any) {
    return this.service.update(id, updateDto, user.userId);
  }

  @Patch(':id/deactivate')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  deactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deactivate(id, user.userId);
  }

  @Patch(':id/reactivate')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  reactivate(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.reactivate(id, user.userId);
  }

  @Delete(':id')
  @Roles('MILL_MASTER', 'GATE_CLERK')
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.remove(id, user.userId);
  }
}
