import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as securitySchema from './schema/security.schema';
import * as auditSchema from './schema/audit.schema';
import * as mastersSchema from './schema/masters.schema';
import * as inwardSchema from './schema/inward.schema';
import * as inventorySchema from './schema/inventory.schema';
import * as labSchema from './schema/lab.schema';
import * as recipesSchema from './schema/recipes.schema';
import * as programsSchema from './schema/programs.schema';
import * as executionSchema from './schema/execution.schema';
import * as qcSchema from './schema/qc.schema';
import * as chemicalsSchema from './schema/chemicals.schema';
import * as outwardSchema from './schema/outward.schema';
import * as hrSchema from './schema/hr.schema';

export const DRIZZLE = Symbol('DRIZZLE_CONNECTION');

@Global()
@Module({
  providers: [
    {
      provide: DRIZZLE,
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
        const databaseUrl = configService.get<string>('DATABASE_URL')!;
        // Startup schema guards (ADD COLUMN IF NOT EXISTS, etc.) emit harmless NOTICEs; keep logs clean.
        const queryClient = postgres(databaseUrl, { onnotice: () => {} });
        return drizzle(queryClient, {
          schema: {
            ...securitySchema,
            ...auditSchema,
            ...mastersSchema,
            ...inwardSchema,
            ...inventorySchema,
            ...labSchema,
            ...recipesSchema,
            ...programsSchema,
            ...executionSchema,
            ...qcSchema,
            ...chemicalsSchema,
            ...outwardSchema,
            ...hrSchema,
          },
        });
      },
    },
  ],
  exports: [DRIZZLE],
})
export class DrizzleModule {}
