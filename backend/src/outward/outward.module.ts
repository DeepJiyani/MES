import { Module } from '@nestjs/common';
import { OutwardService } from './outward.service';
import { OutwardController } from './outward.controller';
import { AuditModule } from '../audit/audit.module';
import { DrizzleModule } from '../drizzle/drizzle.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [DrizzleModule, AuditModule, NotificationsModule],
  providers: [OutwardService],
  controllers: [OutwardController],
  exports: [OutwardService],
})
export class OutwardModule {}
