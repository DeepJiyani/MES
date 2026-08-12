import { Module } from '@nestjs/common';
import { ProcesssService } from './processes.service';
import { ProcesssController } from './processes.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [ProcesssController],
  providers: [ProcesssService],
  exports: [ProcesssService],
})
export class ProcesssModule {}
