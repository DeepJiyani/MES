import { pgTable, uuid, varchar, numeric, date, timestamp } from 'drizzle-orm/pg-core';
import { inward_lots } from './inward.schema';
import { customers } from './masters.schema';
import { programs } from './programs.schema';
import { users } from './security.schema';

export const outward_bills = pgTable('outward_bills', {
  id: uuid('id').primaryKey().defaultRandom(),
  outward_bill_id: varchar('outward_bill_id', { length: 32 }).notNull().unique(),
  lot_id: uuid('lot_id').references(() => inward_lots.id),
  customer_id: uuid('customer_id').references(() => customers.id),
  dispatched_meters: numeric('dispatched_meters', { precision: 14, scale: 3 }).notNull(),
  job_work_rate: numeric('job_work_rate', { precision: 14, scale: 2 }).notNull(),
  total_job_work_amount: numeric('total_job_work_amount', { precision: 14, scale: 2 }).notNull(),
  configured_margin_percent: numeric('configured_margin_percent', { precision: 6, scale: 3 }).notNull(),
  calculated_margin_amount: numeric('calculated_margin_amount', { precision: 14, scale: 2 }).notNull(),
  dispatch_date: date('dispatch_date').notNull(),
  created_by: uuid('created_by').references(() => users.id),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  billing_unit: varchar('billing_unit', { length: 16 }).notNull(),
});

export const outward_items = pgTable('outward_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  outward_bill_id: uuid('outward_bill_id').references(() => outward_bills.id),
  program_id: uuid('program_id').references(() => programs.id),
  quantity_meters: numeric('quantity_meters', { precision: 14, scale: 3 }).notNull(),
  quantity_kg: numeric('quantity_kg', { precision: 14, scale: 3 }),
  rate: numeric('rate', { precision: 14, scale: 2 }).notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
});
