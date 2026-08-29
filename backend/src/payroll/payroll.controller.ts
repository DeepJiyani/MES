import { Controller, Post, Get, Patch, Param, Body, Query, UseGuards, ValidationPipe, ForbiddenException } from '@nestjs/common';
import { PayrollService } from './payroll.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { CalculatePayrollDto, CalculateAllPayrollDto, UpdatePayrollStatusDto } from './dto/payroll.dto';

@Controller('payroll')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Post('calculate')
  @Roles('MILL_MASTER', 'HR_ADMIN')
  async calculatePayroll(
    @Body(new ValidationPipe({ transform: true })) dto: CalculatePayrollDto,
    @CurrentUser() user: any,
  ) {
    return this.payrollService.calculatePayroll(dto, user.userId);
  }

  @Post('calculate-all')
  @Roles('MILL_MASTER', 'HR_ADMIN')
  async calculateAllPayroll(
    @Body(new ValidationPipe({ transform: true })) dto: CalculateAllPayrollDto,
    @CurrentUser() user: any,
  ) {
    return this.payrollService.calculateAllPayroll(dto, user.userId);
  }

  @Get()
  @Roles('MILL_MASTER', 'HR_ADMIN')
  async getPayrollRecords(
    @Query('payroll_month') payrollMonth?: string,
    @Query('status') status?: string,
  ) {
    return this.payrollService.getPayrollRecords(payrollMonth, status);
  }

  @Get(':id')
  @Roles('MILL_MASTER', 'HR_ADMIN')
  async getPayrollById(@Param('id') id: string) {
    return this.payrollService.getPayrollById(id);
  }

  @Patch(':id/status')
  @Roles('MILL_MASTER', 'HR_ADMIN')
  async updatePayrollStatus(
    @Param('id') id: string,
    @Body(new ValidationPipe({ transform: true })) dto: UpdatePayrollStatusDto,
    @CurrentUser() user: any,
  ) {
    if (dto.status === 'PAID' && user.role !== 'MILL_MASTER') {
      throw new ForbiddenException('Only MILL_MASTER can set payroll to PAID');
    }
    return this.payrollService.updatePayrollStatus(id, dto, user.userId);
  }
}
