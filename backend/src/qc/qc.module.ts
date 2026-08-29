import { Module } from '@nestjs/common';
import { QcController } from './qc.controller';
import { QcService } from './qc.service';
import { DrizzleModule } from '../drizzle/drizzle.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [DrizzleModule, AuditModule, NotificationsModule],
  controllers: [QcController],
  providers: [QcService],
})
export class QcModule {}
