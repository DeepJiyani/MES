import { Module } from '@nestjs/common';
import { WeaversService } from './weavers.service';
import { WeaversController } from './weavers.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [WeaversController],
  providers: [WeaversService],
  exports: [WeaversService],
})
export class WeaversModule {}
