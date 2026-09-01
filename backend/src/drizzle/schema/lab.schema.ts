import { pgTable, uuid, varchar, numeric, timestamp, integer } from 'drizzle-orm/pg-core';
import { customers, weavers, qualities, colors, processes } from './masters.schema';
import { users } from './security.schema';

export const lab_trials = pgTable('lab_trials', {
  id: uuid('id').primaryKey().defaultRandom(),
  lab_process_id: varchar('lab_process_id', { length: 32 }).notNull().unique(),
  customer_id: uuid('customer_id').references(() => customers.id),
  weaver_id: uuid('weaver_id').references(() => weavers.id),
  quality_id: uuid('quality_id').references(() => qualities.id),
  color_id: uuid('color_id').references(() => colors.id),
  target_color: varchar('target_color', { length: 64 }),
  color_density_percent: numeric('color_density_percent', { precision: 5, scale: 2 }).notNull(),
  lab_assistant_id: uuid('lab_assistant_id').references(() => users.id),
  status: varchar('status', { length: 32 }).notNull(),
  approved_by: uuid('approved_by').references(() => users.id),
  approved_at: timestamp('approved_at', { withTimezone: true }),
  gsm: numeric('gsm', { precision: 10, scale: 2 }),
  glm: numeric('glm', { precision: 10, scale: 2 }),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
