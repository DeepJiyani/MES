import { pgTable, uuid, varchar, jsonb, timestamp, text } from 'drizzle-orm/pg-core';
import { customType } from 'drizzle-orm/pg-core';
import { users } from './security.schema';

const inet = customType<{ data: string }>({
  dataType() {
    return 'inet';
  },
});

export const audit_logs = pgTable('audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  user_id: uuid('user_id').references(() => users.id),
  action: varchar('action', { length: 128 }).notNull(),
  entity_type: varchar('entity_type', { length: 128 }).notNull(),
  entity_id: uuid('entity_id'),
  old_data: jsonb('old_data'),
  new_data: jsonb('new_data'),
  ip_address: inet('ip_address'),
  device_info: text('device_info'),
  result: varchar('result', { length: 32 }).notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
