import { Module } from '@nestjs/common';
import { QualitysService } from './qualities.service';
import { QualitysController } from './qualities.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [QualitysController],
  providers: [QualitysService],
  exports: [QualitysService],
})
export class QualitysModule {}
