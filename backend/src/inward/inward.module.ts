import { Module } from '@nestjs/common';
import { InwardController } from './inward.controller';
import { InwardService } from './inward.service';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [AuditModule, NotificationsModule],
  controllers: [InwardController],
  providers: [InwardService],
  exports: [InwardService],
})
export class InwardModule {}
