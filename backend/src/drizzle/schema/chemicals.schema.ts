import { pgTable, uuid, varchar, boolean, numeric, timestamp } from 'drizzle-orm/pg-core';
import { program_steps } from './programs.schema';
import { process_executions } from './execution.schema';
import { users } from './security.schema';

export const chemicals = pgTable('chemicals', {
  id: uuid('id').primaryKey().defaultRandom(),
  chemical_code: varchar('chemical_code', { length: 32 }).notNull().unique(),
  chemical_name: varchar('chemical_name', { length: 128 }).notNull(),
  chemical_group: varchar('chemical_group', { length: 255 }),
  unit: varchar('unit', { length: 32 }),
  visual_icon: varchar('visual_icon', { length: 128 }),
  color_tag: varchar('color_tag', { length: 32 }),
  color_code: varchar('color_code', { length: 32 }),
  is_active: boolean('is_active').default(true),
});

export const chemical_transactions = pgTable('chemical_transactions', {
  id: uuid('id').primaryKey().defaultRandom(),
  chemical_id: uuid('chemical_id').references(() => chemicals.id),
  transaction_type: varchar('transaction_type', { length: 32 }).notNull(),
  quantity: numeric('quantity', { precision: 14, scale: 3 }).notNull(),
  unit: varchar('unit', { length: 32 }).notNull(),
  program_step_id: uuid('program_step_id').references(() => program_steps.id),
  execution_id: uuid('execution_id').references(() => process_executions.id),
  requested_by: uuid('requested_by').references(() => users.id),
  fulfilled_by: uuid('fulfilled_by').references(() => users.id),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const chemicalUnits = pgTable('chemical_units', {
  id: uuid('id').primaryKey().defaultRandom(),
  unit_name: varchar('unit_name', { length: 32 }).notNull().unique(),
  description: varchar('description', { length: 255 }),
  is_active: boolean('is_active').default(true),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
