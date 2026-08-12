import { Injectable, Inject } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as auditSchema from '../drizzle/schema/audit.schema';

export interface CreateAuditLogParams {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldData?: Record<string, any> | null;
  newData?: Record<string, any> | null;
  ipAddress?: string | null;
  deviceInfo?: string | null;
  result?: 'SUCCESS' | 'FAILED';
}

@Injectable()
export class AuditService {
  constructor(@Inject(DRIZZLE) private db: PostgresJsDatabase<typeof auditSchema>) {}

  private sanitize(data?: Record<string, any> | null) {
    if (!data) return null;
    const copy = { ...data };
    delete copy.password;
    delete copy.password_hash;
    delete copy.access_token;
    delete copy.refresh_token;
    return copy;
  }

  async logTx(tx: any, params: CreateAuditLogParams) {
    await tx.insert(auditSchema.audit_logs).values({
      user_id: params.userId || null,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId || null,
      old_data: this.sanitize(params.oldData),
      new_data: this.sanitize(params.newData),
      ip_address: params.ipAddress || null,
      device_info: params.deviceInfo || null,
      result: params.result || 'SUCCESS',
    });
  }

  async log(params: CreateAuditLogParams) {
    await this.logTx(this.db, params);
  }
}
