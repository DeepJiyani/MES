import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Inject } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { REDIS_CLIENT } from '../redis/redis.module';
import { Controller, Get } from '@nestjs/common';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { sql } from 'drizzle-orm';
import Redis from 'ioredis';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase,
    @Inject(REDIS_CLIENT) private redis: Redis,
  ) {}

  @Get()
  async check() {
    let dbStatus = 'disconnected';
    let redisStatus = 'disconnected';

    try {
      await this.db.execute(sql`SELECT 1`);
      dbStatus = 'connected';
    } catch (e) {
      dbStatus = `error: ${e.message}`;
    }

    try {
      const ping = await this.redis.ping();
      if (ping === 'PONG') redisStatus = 'connected';
    } catch (e) {
      redisStatus = `error: ${e.message}`;
    }

    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        database: dbStatus,
        redis: redisStatus,
      },
    };
  }
}

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
