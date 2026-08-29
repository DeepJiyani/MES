import { Module } from '@nestjs/common';
import { ReworkController } from './rework.controller';
import { ReworkService } from './rework.service';
import { DrizzleModule } from '../drizzle/drizzle.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [DrizzleModule, AuditModule, NotificationsModule],
  controllers: [ReworkController],
  providers: [ReworkService],
})
export class ReworkModule {}
