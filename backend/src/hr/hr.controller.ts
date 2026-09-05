import { Controller, Post, Get, Patch, Param, Body, Query, UseGuards, ValidationPipe, HttpCode, HttpStatus } from '@nestjs/common';
import { HrService } from './hr.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateEmployeeDto, UpdateEmployeeDto, BatchAttendanceDto } from './dto/hr.dto';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

@Controller('hr')
@UseGuards(JwtAuthGuard, RolesGuard)
export class HrController {
  constructor(private readonly hrService: HrService) {}

  @Post('employees')
  @Roles('MILL_MASTER', 'HR_ADMIN')
  async createEmployee(
    @Body(new ValidationPipe({ transform: true })) dto: CreateEmployeeDto,
    @CurrentUser() user: any,
  ) {
    return this.hrService.createEmployee(dto, user.userId);
  }

  @Get('employees')
  @Roles('MILL_MASTER', 'HR_ADMIN')
  async getEmployees(@Query() query: PaginationQueryDto) {
    return this.hrService.getEmployees(query);
  }

  @Get('employees/:id')
  @Roles('MILL_MASTER', 'HR_ADMIN')
  async getEmployeeById(@Param('id') id: string) {
    return this.hrService.getEmployeeById(id);
  }

  @Patch('employees/:id')
  @Roles('MILL_MASTER', 'HR_ADMIN')
  async updateEmployee(
    @Param('id') id: string,
    @Body(new ValidationPipe({ transform: true })) dto: UpdateEmployeeDto,
    @CurrentUser() user: any,
  ) {
    return this.hrService.updateEmployee(id, dto, user.userId);
  }

  @Post('attendance/batch')
  @HttpCode(HttpStatus.OK)
  @Roles('MILL_MASTER', 'HR_ADMIN')
  async batchUpsertAttendance(
    @Body(new ValidationPipe({ transform: true })) dto: BatchAttendanceDto,
    @CurrentUser() user: any,
  ) {
    return this.hrService.batchUpsertAttendance(dto, user.userId);
  }

  @Get('attendance')
  @Roles('MILL_MASTER', 'HR_ADMIN')
  async getAttendance(
    @Query('employee_id') employeeId: string,
    @Query('month') month: string, // YYYY-MM
  ) {
    if (!employeeId || !month) {
      throw new Error('employee_id and month are required');
    }
    return this.hrService.getAttendance(employeeId, month);
  }
}
