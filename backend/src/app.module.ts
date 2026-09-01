import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DrizzleModule } from './drizzle/drizzle.module';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './auth/auth.module';
import { HealthModule } from './health/health.module';
import { UsersModule } from './users/users.module';
import { CustomersModule } from './customers/customers.module';
import { WeaversModule } from './weavers/weavers.module';
import { QualitysModule } from './qualities/qualities.module';
import { ColorsModule } from './colors/colors.module';
import { MachinesModule } from './machines/machines.module';
import { ProcesssModule } from './processes/processes.module';
import { ChemicalsModule } from './chemicals/chemicals.module';
import { InwardModule } from './inward/inward.module';
import { InventoryModule } from './inventory/inventory.module';
import { LabModule } from './lab/lab.module';
import { RecipesModule } from './recipes/recipes.module';
import { ProgramsModule } from './programs/programs.module';
import { PlanningModule } from './planning/planning.module';
import { ExecutionModule } from './execution/execution.module';
import { QcModule } from './qc/qc.module';
import { ReworkModule } from './rework/rework.module';
import { BreakdownsModule } from './breakdowns/breakdowns.module';
import { StoreModule } from './store/store.module';
import { OutwardModule } from './outward/outward.module';
import { BillingModule } from './billing/billing.module';
import { HrModule } from './hr/hr.module';
import { PayrollModule } from './payroll/payroll.module';
import { ReportsModule } from './reports/reports.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuditModule } from './audit/audit.module';
import { CommonModule } from './common/common.module';
import { SettingsModule } from './settings/settings.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '../.env',
    }),
    SettingsModule,
    DrizzleModule,
    RedisModule,
    AuthModule,
    HealthModule,
    UsersModule,
    CustomersModule,
    WeaversModule,
    QualitysModule,
    ColorsModule,
    MachinesModule,
    ProcesssModule,
    ChemicalsModule,
    InwardModule,
    InventoryModule,
    LabModule,
    RecipesModule,
    ProgramsModule,
    PlanningModule,
    ExecutionModule,
    QcModule,
    ReworkModule,
    BreakdownsModule,
    StoreModule,
    OutwardModule,
    BillingModule,
    HrModule,
    PayrollModule,
    ReportsModule,
    NotificationsModule,
    AuditModule,
    CommonModule,
  ],
})
export class AppModule { }
