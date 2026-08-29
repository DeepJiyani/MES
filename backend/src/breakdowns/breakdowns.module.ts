import { Module } from '@nestjs/common';
import { BreakdownsController } from './breakdowns.controller';
import { BreakdownsService } from './breakdowns.service';
import { DrizzleModule } from '../drizzle/drizzle.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [DrizzleModule, AuditModule, NotificationsModule],
  controllers: [BreakdownsController],
  providers: [BreakdownsService],
})
export class BreakdownsModule {}
