import { Module } from '@nestjs/common';
import { ProgramsService } from './programs.service';
import { ProgramsController } from './programs.controller';
import { DrizzleModule } from '../drizzle/drizzle.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RecipesModule } from '../recipes/recipes.module';

@Module({
  imports: [DrizzleModule, AuditModule, NotificationsModule, RecipesModule],
  controllers: [ProgramsController],
  providers: [ProgramsService],
})
export class ProgramsModule {}

