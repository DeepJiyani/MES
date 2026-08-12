import { Module } from '@nestjs/common';
import { InwardController } from './inward.controller';
import { InwardService } from './inward.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [InwardController],
  providers: [InwardService],
  exports: [InwardService],
})
export class InwardModule {}
