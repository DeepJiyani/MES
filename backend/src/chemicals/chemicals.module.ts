import { Module } from '@nestjs/common';
import { ChemicalsService } from './chemicals.service';
import { ChemicalsController } from './chemicals.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [ChemicalsController],
  providers: [ChemicalsService],
  exports: [ChemicalsService],
})
export class ChemicalsModule {}
