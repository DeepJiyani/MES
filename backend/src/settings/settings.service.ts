import { Injectable, Inject, OnModuleInit, BadRequestException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { sql, eq } from 'drizzle-orm';
import * as mastersSchema from '../drizzle/schema/masters.schema';

export interface UploadedLogoFile {
  buffer: Buffer;
  mimetype: string;
  size?: number;
  originalname?: string;
}

@Injectable()
export class SettingsService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof mastersSchema>,
  ) {}

  async onModuleInit() {
    await this.db.execute(sql`
      CREATE TABLE IF NOT EXISTS app_settings (
        key VARCHAR(64) PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  async getAllSettings(): Promise<Record<string, any>> {
    const rows = await this.db.select().from(mastersSchema.appSettings);
    const result: Record<string, any> = {};
    for (const row of rows) {
      result[row.key] = row.value;
    }
    return result;
  }

  async getSetting(key: string): Promise<any> {
    const rows = await this.db
      .select()
      .from(mastersSchema.appSettings)
      .where(eq(mastersSchema.appSettings.key, key));
    if (rows.length === 0) return null;
    return rows[0].value;
  }

  async updateSettings(settings: Record<string, any>): Promise<Record<string, any>> {
    for (const [key, value] of Object.entries(settings)) {
      if (value === undefined) continue;

      await this.db
        .insert(mastersSchema.appSettings)
        .values({
          key,
          value,
          updated_at: new Date(),
        })
        .onConflictDoUpdate({
          target: mastersSchema.appSettings.key,
          set: {
            value,
            updated_at: new Date(),
          },
        });
    }
    return this.getAllSettings();
  }

  async saveLogo(file: UploadedLogoFile): Promise<string> {
    if (!file || !file.buffer) {
      throw new BadRequestException('NO_FILE_PROVIDED');
    }

    const allowedMimeTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException('INVALID_FILE_TYPE');
    }

    const base64Data = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
    await this.updateSettings({ company_logo: base64Data });
    return base64Data;
  }
}
